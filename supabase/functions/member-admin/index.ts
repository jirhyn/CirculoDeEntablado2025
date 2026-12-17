// Supabase Edge Function: member-admin
// Trusted, server-side operations for administrator-managed member accounts.
// The service-role key only ever exists here (injected by Supabase) — never in the Vite frontend.
//
// Deploy:  supabase functions deploy member-admin
// Secrets: supabase secrets set SITE_URL=https://your-app.vercel.app
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const fail = (error: string, status = 400, code?: string) => json({ ok: false, error, code }, status);

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ACCOUNT_STATUSES = ["active", "pending_activation", "inactive", "suspended", "archived"];
const MEMBERSHIP_STATUSES = ["active", "inactive", "lapsed", "alumni"];
const BAN = "876000h"; // ~100 years

const clean = (v: unknown, max = 200): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
};

const EMAIL_HELP =
  "The account could not be emailed. Configure an SMTP provider in Supabase → Authentication → Emails → SMTP Settings " +
  "(the built-in mailer only delivers to project team members), and make sure SITE_URL is set as a function secret " +
  "and listed under Authentication → URL Configuration → Redirect URLs.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("Method not allowed", 405);

  // ---- 1. Authenticate the caller with their own JWT --------------------------------------
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return fail("Authentication required", 401);
  const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) return fail("Your session has expired. Please sign in again.", 401);
  const caller = userData.user;

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

  // ---- 2. Authorise from trusted database records -----------------------------------------
  const { data: allowed } = await admin.rpc("user_has_permission", { uid: caller.id, perm: "members.manage" });
  if (!allowed) return fail("You do not have permission to manage member accounts.", 403, "forbidden");
  const { data: callerIsSuper } = await admin.rpc("user_is_super_admin", { uid: caller.id });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request body");
  }
  const action = String(body.action ?? "");

  const audit = (act: string, entity: string, id: string | null, details: Record<string, unknown> = {}) =>
    admin.from("audit_logs").insert({
      actor_id: caller.id, actor_email: caller.email, action: act, entity_type: entity, entity_id: id, details,
    });
  const history = (memberId: string, type: string, description: string, oldV?: string | null, newV?: string | null) =>
    admin.from("membership_history").insert({
      member_id: memberId, event_type: type, description, old_value: oldV ?? null, new_value: newV ?? null,
      created_by: caller.id,
    });

  // Administrator accounts may only be changed by a Super Administrator.
  const targetIsAdmin = async (uid: string) => {
    const { data } = await admin.from("user_roles").select("roles!inner(is_admin)").eq("user_id", uid).eq("roles.is_admin", true);
    return (data?.length ?? 0) > 0;
  };
  const guardTarget = async (uid: string) => {
    if (uid === caller.id) return fail("You cannot change your own account here.", 403);
    if ((await targetIsAdmin(uid)) && !callerIsSuper)
      return fail("Only a Super Administrator can change administrator accounts.", 403);
    return null;
  };
  const memberById = async (id: string) => {
    const { data } = await admin.from("members").select("*, profiles!inner(id,email,full_name,account_status)").eq("id", id).maybeSingle();
    return data as any;
  };

  try {
    // ======================= CREATE MEMBER ACCOUNT =======================
    if (action === "create_member") {
      const fullName = clean(body.full_name, 120);
      const email = clean(body.email, 254)?.toLowerCase() ?? "";
      if (!fullName || fullName.length < 2) return fail("Full name is required.");
      if (!EMAIL_RE.test(email)) return fail("A valid email address is required.");
      const accountStatus = String(body.account_status ?? "pending_activation");
      const membershipStatus = String(body.membership_status ?? "active");
      if (!ACCOUNT_STATUSES.includes(accountStatus) || accountStatus === "archived") return fail("Invalid account status.");
      if (!MEMBERSHIP_STATUSES.includes(membershipStatus)) return fail("Invalid membership status.");
      const studentNumber = clean(body.student_number, 40);

      const { data: dupProfile } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
      if (dupProfile) return fail("An account with this email address already exists.", 409, "email_exists");
      if (studentNumber) {
        const { data: dupStudent } = await admin.from("members").select("id").eq("student_number", studentNumber).maybeSingle();
        if (dupStudent) return fail("A member with this student number already exists.", 409, "student_exists");
      }
      // Remove orphaned auth users (created earlier but never given a profile)
      const { data: existingAuthId } = await admin.rpc("find_auth_user_id", { lookup_email: email });
      if (existingAuthId) await admin.auth.admin.deleteUser(existingAuthId as string);

      // Secure invitation: the member sets their own password. No password is ever generated or shown.
      const redirectTo = SITE_URL ? `${SITE_URL}/set-password` : undefined;
      const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
        redirectTo, data: { full_name: fullName },
      });
      if (inviteErr || !invited?.user) {
        const orphan = await admin.rpc("find_auth_user_id", { lookup_email: email });
        if (orphan.data) await admin.auth.admin.deleteUser(orphan.data as string);
        return fail(`Account was NOT created. ${EMAIL_HELP} (Supabase said: ${inviteErr?.message ?? "unknown error"})`, 502, "email_delivery_failed");
      }
      const uid = invited.user.id;

      const rollback = async (msg: string) => {
        await admin.auth.admin.deleteUser(uid);
        return fail(msg, 500);
      };

      const { error: pErr } = await admin.from("profiles").insert({
        id: uid, email, full_name: fullName, contact_number: clean(body.contact_number, 30),
        account_status: accountStatus, created_by: caller.id,
      });
      if (pErr) return rollback(`Could not create the member profile: ${pErr.message}`);

      const { data: member, error: mErr } = await admin.from("members").insert({
        user_id: uid, student_number: studentNumber, college: clean(body.college, 120), course: clean(body.course, 120),
        year_level: clean(body.year_level, 40), committee_id: clean(body.committee_id, 40),
        membership_role: clean(body.membership_role, 80) ?? "Member", membership_status: membershipStatus,
      }).select("id").single();
      if (mErr || !member) return rollback(`Could not create the member record: ${mErr?.message}`);

      const { data: role } = await admin.from("roles").select("id").eq("key", "member").single();
      const { error: rErr } = await admin.from("user_roles").insert({ user_id: uid, role_id: role!.id, assigned_by: caller.id });
      if (rErr) return rollback(`Could not assign the Member role: ${rErr.message}`);

      if (accountStatus === "inactive" || accountStatus === "suspended") {
        await admin.auth.admin.updateUserById(uid, { ban_duration: BAN });
      }
      await history(member.id, "account", "Member account created by an administrator", null, accountStatus);
      await audit("create_member_account", "members", member.id, { email, full_name: fullName, account_status: accountStatus });
      return json({ ok: true, member_id: member.id, user_id: uid, message: `Invitation sent to ${email}. The member must open the email link to set a password.` });
    }

    // ======================= UPDATE MEMBER =======================
    if (action === "update_member") {
      const m = await memberById(String(body.member_id ?? ""));
      if (!m) return fail("Member not found.", 404);
      const denied = await guardTarget(m.user_id);
      if (denied) return denied;
      const fullName = clean(body.full_name, 120);
      if (!fullName || fullName.length < 2) return fail("Full name is required.");
      const membershipStatus = String(body.membership_status ?? m.membership_status);
      if (!MEMBERSHIP_STATUSES.includes(membershipStatus)) return fail("Invalid membership status.");
      const studentNumber = clean(body.student_number, 40);
      if (studentNumber && studentNumber !== m.student_number) {
        const { data: dup } = await admin.from("members").select("id").eq("student_number", studentNumber).neq("id", m.id).maybeSingle();
        if (dup) return fail("Another member already uses this student number.", 409);
      }
      const { error: pErr } = await admin.from("profiles").update({ full_name: fullName, contact_number: clean(body.contact_number, 30) }).eq("id", m.user_id);
      if (pErr) return fail(pErr.message, 500);
      const patch = {
        student_number: studentNumber, college: clean(body.college, 120), course: clean(body.course, 120),
        year_level: clean(body.year_level, 40), committee_id: clean(body.committee_id, 40),
        membership_role: clean(body.membership_role, 80) ?? "Member", membership_status: membershipStatus,
      };
      const { error: mErr } = await admin.from("members").update(patch).eq("id", m.id);
      if (mErr) return fail(mErr.message, 500);
      if (membershipStatus !== m.membership_status)
        await history(m.id, "membership_status", "Membership status changed", m.membership_status, membershipStatus);
      if (patch.membership_role !== m.membership_role)
        await history(m.id, "membership_role", "Membership role changed", m.membership_role, patch.membership_role);
      if (patch.committee_id !== m.committee_id) await history(m.id, "committee", "Committee assignment changed", m.committee_id, patch.committee_id);
      await audit("update_member", "members", m.id, { changes: patch, full_name: fullName });
      return json({ ok: true, message: "Member details updated." });
    }

    // ======================= ACCOUNT STATUS =======================
    if (action === "set_account_status") {
      const status = String(body.status ?? "");
      if (!ACCOUNT_STATUSES.includes(status) || status === "pending_activation" || status === "archived")
        return fail("Invalid account status.");
      const m = await memberById(String(body.member_id ?? ""));
      if (!m) return fail("Member not found.", 404);
      const denied = await guardTarget(m.user_id);
      if (denied) return denied;
      const previous = m.profiles.account_status as string;
      if (previous === "pending_activation" && status === "active")
        return fail("A pending member becomes active after setting their own password from the invitation link.", 400);

      const { error } = await admin.from("profiles").update({ account_status: status }).eq("id", m.user_id);
      if (error) return fail(error.message, 500);
      if (status === "inactive" || status === "suspended") {
        await admin.auth.admin.updateUserById(m.user_id, { ban_duration: BAN });
        await admin.rpc("revoke_user_sessions", { uid: m.user_id }); // invalidate existing sessions
      } else {
        await admin.auth.admin.updateUserById(m.user_id, { ban_duration: "none" });
      }
      if (m.archived_at) await admin.from("members").update({ archived_at: null }).eq("id", m.id);
      await history(m.id, "account", `Account status changed to ${status}`, previous, status);
      await audit("set_account_status", "members", m.id, { from: previous, to: status });
      return json({ ok: true, message: `Account is now ${status}.` });
    }

    // ======================= PASSWORD RESET / RE-INVITE =======================
    if (action === "send_reset") {
      const m = await memberById(String(body.member_id ?? ""));
      if (!m) return fail("Member not found.", 404);
      const denied = await guardTarget(m.user_id);
      if (denied) return denied;
      const email = m.profiles.email as string;
      const redirectTo = SITE_URL ? `${SITE_URL}/set-password` : undefined;
      let errMsg: string | undefined;
      if (m.profiles.account_status === "pending_activation") {
        const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo, data: { full_name: m.profiles.full_name } });
        errMsg = error?.message;
      } else {
        const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
        const { error } = await anon.auth.resetPasswordForEmail(email, { redirectTo });
        errMsg = error?.message;
      }
      if (errMsg) return fail(`Instructions were NOT sent. ${EMAIL_HELP} (Supabase said: ${errMsg})`, 502, "email_delivery_failed");
      await history(m.id, "account", "Password reset / activation instructions sent");
      await audit("send_password_reset", "members", m.id, { email });
      return json({ ok: true, message: `Password setup instructions were sent to ${email}.` });
    }

    // ======================= ARCHIVE =======================
    if (action === "archive_member") {
      const m = await memberById(String(body.member_id ?? ""));
      if (!m) return fail("Member not found.", 404);
      const denied = await guardTarget(m.user_id);
      if (denied) return denied;
      await admin.from("profiles").update({ account_status: "archived" }).eq("id", m.user_id);
      await admin.from("members").update({ archived_at: new Date().toISOString(), membership_status: "inactive" }).eq("id", m.id);
      await admin.auth.admin.updateUserById(m.user_id, { ban_duration: BAN });
      await admin.rpc("revoke_user_sessions", { uid: m.user_id });
      await history(m.id, "account", "Account archived", m.profiles.account_status, "archived");
      await audit("archive_member", "members", m.id, { email: m.profiles.email });
      return json({ ok: true, message: "Member archived. Their login is disabled and records are retained." });
    }

    // ======================= PERMANENT DELETE (archived only, Super Admin) =======================
    if (action === "delete_member") {
      if (!callerIsSuper) return fail("Only a Super Administrator can permanently delete accounts.", 403);
      const m = await memberById(String(body.member_id ?? ""));
      if (!m) return fail("Member not found.", 404);
      const denied = await guardTarget(m.user_id);
      if (denied) return denied;
      if (m.profiles.account_status !== "archived") return fail("Only archived accounts can be permanently deleted. Archive the account first.");
      await audit("delete_member", "members", m.id, { email: m.profiles.email, full_name: m.profiles.full_name });
      const { error } = await admin.auth.admin.deleteUser(m.user_id);
      if (error) return fail(error.message, 500);
      return json({ ok: true, message: "Account permanently deleted." });
    }

    return fail("Unknown action.", 400);
  } catch (e) {
    console.error(e);
    return fail("Unexpected server error. Please try again.", 500);
  }
});
