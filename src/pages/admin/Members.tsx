import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Alert, Badge, Button, ConfirmDialog, EmptyState, Field, inputCls, Modal, PageHeader, QueryState, ResponsiveTable, SearchInput, StatusBadge, Tabs, useToast, type Column } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { callMemberAdmin, errorMessage, supabase, unwrap } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { downloadCsv, fmtDate, fmtDateTime, fmtMoney, isEmail, label, type Row } from "@/lib/utils";

const ACCOUNT_STATUSES = ["active", "pending_activation", "inactive", "suspended"];
const MEMBERSHIP_STATUSES = ["active", "inactive", "lapsed", "alumni"];

const blank = {
  full_name: "", email: "", contact_number: "", student_number: "", college: "", course: "", year_level: "",
  committee_id: "", membership_role: "Member", membership_status: "active", account_status: "pending_activation",
};
type FormState = typeof blank;

function MemberForm({ member, committees, prefill, onClose, onDone }: { member: Row | null; committees: Row[]; prefill?: Partial<FormState>; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<FormState>(() =>
    member
      ? {
          full_name: member.profiles.full_name, email: member.profiles.email, contact_number: member.profiles.contact_number ?? "",
          student_number: member.student_number ?? "", college: member.college ?? "", course: member.course ?? "", year_level: member.year_level ?? "",
          committee_id: member.committee_id ?? "", membership_role: member.membership_role, membership_status: member.membership_status,
          account_status: member.profiles.account_status,
        }
      : { ...blank, ...prefill },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async () => {
    const er: Record<string, string> = {};
    if (f.full_name.trim().length < 2) er.full_name = "Full name is required.";
    if (!member && !isEmail(f.email)) er.email = "A valid email address is required.";
    if (!f.membership_role.trim()) er.membership_role = "Membership role is required.";
    setErrors(er);
    setFailure(null);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const payload = { ...f, committee_id: f.committee_id || null };
      if (member) {
        await callMemberAdmin({ action: "update_member", member_id: member.id, ...payload });
        toast("success", "Member details updated.");
        onDone();
      } else {
        const res = await callMemberAdmin({ action: "create_member", ...payload });
        setResult(res.message ?? "Member account created.");
      }
    } catch (e) {
      setFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (result)
    return (
      <Modal open onClose={onDone} title="Account created" size="sm" footer={<Button onClick={onDone}>Done</Button>}>
        <Alert tone="success" title="Member account created securely">{result}</Alert>
        <p className="mt-3 text-sm text-stone-600">No password was generated or displayed. The member chooses their own password through the secure link. The operation was recorded in the audit log.</p>
      </Modal>
    );

  return (
    <Modal
      open onClose={onClose} size="lg" title={member ? "Edit member" : "Create member account"}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>{member ? "Save changes" : "Create account & send invitation"}</Button></>}
    >
      {failure && <Alert tone="error" className="mb-4" title="Could not complete the request">{failure}</Alert>}
      {!member && <Alert tone="info" className="mb-4">A secure invitation email lets the member set their own password. Members never self-register.</Alert>}
      <form className="grid gap-4 sm:grid-cols-2" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label="Full name" htmlFor="m-name" error={errors.full_name} required className="sm:col-span-2"><input id="m-name" className={inputCls} value={f.full_name} onChange={set("full_name")} maxLength={120} /></Field>
        <Field label="Registered email address" htmlFor="m-email" error={errors.email} required hint={member ? "Email can't be changed here." : undefined}><input id="m-email" type="email" inputMode="email" className={inputCls} value={f.email} onChange={set("email")} disabled={!!member} /></Field>
        <Field label="Contact number" htmlFor="m-phone"><input id="m-phone" type="tel" className={inputCls} value={f.contact_number} onChange={set("contact_number")} maxLength={30} /></Field>
        <Field label="Student number" htmlFor="m-sn" hint="If applicable"><input id="m-sn" className={inputCls} value={f.student_number} onChange={set("student_number")} maxLength={40} /></Field>
        <Field label="Year level" htmlFor="m-yl"><input id="m-yl" className={inputCls} value={f.year_level} onChange={set("year_level")} maxLength={40} /></Field>
        <Field label="College / Department" htmlFor="m-col"><input id="m-col" className={inputCls} value={f.college} onChange={set("college")} maxLength={120} /></Field>
        <Field label="Course" htmlFor="m-course"><input id="m-course" className={inputCls} value={f.course} onChange={set("course")} maxLength={120} /></Field>
        <Field label="Committee" htmlFor="m-com">
          <select id="m-com" className={inputCls} value={f.committee_id} onChange={set("committee_id")}>
            <option value="">— None —</option>
            {committees.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Membership role" htmlFor="m-role" error={errors.membership_role} required hint="e.g. Member, Committee Head, Alumnus"><input id="m-role" className={inputCls} value={f.membership_role} onChange={set("membership_role")} maxLength={80} /></Field>
        <Field label="Membership status" htmlFor="m-ms">
          <select id="m-ms" className={inputCls} value={f.membership_status} onChange={set("membership_status")}>{MEMBERSHIP_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
        </Field>
        {!member && (
          <Field label="Account status" htmlFor="m-as" hint="“Pending Activation” until the member sets a password.">
            <select id="m-as" className={inputCls} value={f.account_status} onChange={set("account_status")}>{ACCOUNT_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
          </Field>
        )}
      </form>
    </Modal>
  );
}

function RenewalsTab({ member, canManage }: { member: Row; canManage: boolean }) {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => unwrap(supabase.from("membership_renewals").select("*").eq("member_id", member.id).order("created_at", { ascending: false })), [member.id]);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ school_year: "", amount: "0", status: "completed", renewed_on: new Date().toISOString().slice(0, 10), valid_until: "", notes: "" });
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (f.school_year.trim().length < 4) return toast("error", "Enter the school year (e.g. 2025-2026).");
    if (f.status === "completed" && !f.valid_until) return toast("error", "A completed renewal needs a “valid until” date.");
    setBusy(true);
    const { error: err } = await supabase.from("membership_renewals").insert({
      member_id: member.id, school_year: f.school_year.trim(), amount: Number(f.amount) || 0, status: f.status,
      renewed_on: f.renewed_on || null, valid_until: f.valid_until || null, notes: f.notes.trim() || null,
    });
    setBusy(false);
    if (err) return toast("error", errorMessage(new Error(err.message)));
    toast("success", "Renewal recorded.");
    setAdding(false);
    reload();
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-stone-600">Membership valid until: <strong>{fmtDate(member.valid_until)}</strong></p>
        {canManage && <Button size="sm" icon="plus" onClick={() => setAdding((a) => !a)}>Record renewal</Button>}
      </div>
      {adding && (
        <div className="mb-4 grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3 sm:grid-cols-2">
          <Field label="School year" htmlFor="r-sy" required><input id="r-sy" className={inputCls} value={f.school_year} onChange={(e) => setF({ ...f, school_year: e.target.value })} placeholder="2025-2026" /></Field>
          <Field label="Amount (PHP)" htmlFor="r-am"><input id="r-am" type="number" min="0" step="0.01" className={inputCls} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Status" htmlFor="r-st"><select id="r-st" className={inputCls} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="completed">Completed</option><option value="pending">Pending</option></select></Field>
          <Field label="Renewed on" htmlFor="r-ro"><input id="r-ro" type="date" className={inputCls} value={f.renewed_on} onChange={(e) => setF({ ...f, renewed_on: e.target.value })} /></Field>
          <Field label="Valid until" htmlFor="r-vu"><input id="r-vu" type="date" className={inputCls} value={f.valid_until} onChange={(e) => setF({ ...f, valid_until: e.target.value })} /></Field>
          <Field label="Notes" htmlFor="r-n"><input id="r-n" className={inputCls} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          <div className="flex gap-2 sm:col-span-2"><Button loading={busy} onClick={add}>Save renewal</Button><Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button></div>
        </div>
      )}
      <QueryState loading={loading} error={error} onRetry={reload}>
        {data && data.length ? (
          <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
            {(data as Row[]).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <div><p className="font-semibold text-stone-900">{r.school_year}</p><p className="text-xs text-stone-500">{fmtMoney(r.amount)} · until {fmtDate(r.valid_until)}</p></div>
                <StatusBadge status={r.status} />
              </li>
            ))}
          </ul>
        ) : <EmptyState icon="refresh" title="No renewals recorded" />}
      </QueryState>
    </div>
  );
}

function HistoryTab({ member }: { member: Row }) {
  const { data, loading, error, reload } = useAsync(() => unwrap(supabase.from("membership_history").select("*").eq("member_id", member.id).order("created_at", { ascending: false }).limit(100)), [member.id]);
  return (
    <QueryState loading={loading} error={error} onRetry={reload}>
      {data && data.length ? (
        <ol className="space-y-3 border-l border-stone-200 pl-4">
          {(data as Row[]).map((h) => (
            <li key={h.id} className="relative">
              <span className="absolute -left-[1.3rem] top-1.5 h-2.5 w-2.5 rounded-full bg-crimson-600" />
              <p className="text-sm font-medium text-stone-900">{h.description}</p>
              {(h.old_value || h.new_value) && <p className="text-xs text-stone-600">{h.old_value ? label(h.old_value) : "—"} → {h.new_value ? label(h.new_value) : "—"}</p>}
              <p className="text-xs text-stone-500">{fmtDateTime(h.created_at)}</p>
            </li>
          ))}
        </ol>
      ) : <EmptyState icon="clock" title="No history yet" />}
    </QueryState>
  );
}

function MemberDetail({ member, committees, onClose, onChanged }: { member: Row; committees: Row[]; onClose: () => void; onChanged: () => void }) {
  const { can, access } = useAuth();
  const toast = useToast();
  const canManage = can("members.manage");
  const isSuper = !!access?.roles.some((r) => r.key === "super_admin");
  const [tab, setTab] = useState<"details" | "account" | "renewals" | "history">("details");
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<null | { action: string; status?: string; title: string; message: string; danger?: boolean }>(null);
  const [busy, setBusy] = useState(false);
  const p = member.profiles;

  const run = async (payload: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await callMemberAdmin(payload);
      toast("success", res.message ?? "Done.");
      setConfirm(null);
      onChanged();
      if (payload.action === "delete_member") onClose();
    } catch (e) {
      toast("error", errorMessage(e));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const row = (k: string, v: React.ReactNode) => (
    <div className="rounded-lg bg-stone-50 p-3"><dt className="text-xs text-stone-500">{k}</dt><dd className="mt-0.5 break-words text-sm font-medium text-stone-900">{v || "—"}</dd></div>
  );

  if (editing) return <MemberForm member={member} committees={committees} onClose={() => setEditing(false)} onDone={() => { setEditing(false); onChanged(); }} />;

  return (
    <>
      <Modal open onClose={onClose} size="lg" title={p.full_name} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <StatusBadge status={p.account_status} /><Badge tone="blue">{member.membership_role}</Badge><StatusBadge status={member.membership_status} />
        </div>
        <Tabs tabs={[{ id: "details", label: "Details" }, { id: "account", label: "Account" }, { id: "renewals", label: "Renewals" }, { id: "history", label: "History" }]} value={tab} onChange={setTab} />
        {tab === "details" && (
          <>
            <dl className="grid gap-2 sm:grid-cols-2">
              {row("Email", p.email)}{row("Contact number", p.contact_number)}{row("Student number", member.student_number)}{row("Year level", member.year_level)}
              {row("College / Department", member.college)}{row("Course", member.course)}{row("Committee", member.committees?.name)}{row("Member since", fmtDate(member.member_since))}
              {row("Valid until", fmtDate(member.valid_until))}{row("Archived", member.archived_at ? fmtDate(member.archived_at) : "No")}
            </dl>
            {canManage && <Button className="mt-4" icon="edit" onClick={() => setEditing(true)}>Edit member information</Button>}
          </>
        )}
        {tab === "account" && (
          <div className="space-y-3">
            <p className="text-sm text-stone-600">Passwords are never visible to administrators. Members set their own password through a secure link.</p>
            {!canManage && <Alert tone="info">You have view-only access.</Alert>}
            {canManage && (
              <div className="grid gap-2 sm:grid-cols-2">
                {p.account_status === "pending_activation" ? (
                  <Button variant="secondary" icon="mail" onClick={() => setConfirm({ action: "send_reset", title: "Resend invitation?", message: `A new activation email will be sent to ${p.email}.` })}>Resend invitation</Button>
                ) : (
                  <>
                    <Button variant="secondary" icon="key" onClick={() => setConfirm({ action: "send_reset", title: "Send password reset?", message: `Password reset instructions will be emailed to ${p.email}.` })}>Send password reset</Button>
                    {p.account_status !== "active" && <Button icon="check" onClick={() => setConfirm({ action: "set_account_status", status: "active", title: "Activate account?", message: "The member will be able to sign in again." })}>Activate account</Button>}
                    {p.account_status !== "inactive" && p.account_status !== "archived" && <Button variant="secondary" onClick={() => setConfirm({ action: "set_account_status", status: "inactive", title: "Deactivate account?", message: "The member loses access immediately and existing sessions are revoked.", danger: true })}>Deactivate</Button>}
                    {p.account_status !== "suspended" && p.account_status !== "archived" && <Button variant="danger" onClick={() => setConfirm({ action: "set_account_status", status: "suspended", title: "Suspend account?", message: "Access is blocked immediately and existing sessions are revoked.", danger: true })}>Suspend</Button>}
                  </>
                )}
                {p.account_status !== "archived" && <Button variant="secondary" icon="archive" onClick={() => setConfirm({ action: "archive_member", title: "Archive this member?", message: "Login is disabled and the member is hidden from active lists. Records are retained and the account can be restored.", danger: true })}>Archive</Button>}
                {p.account_status === "archived" && isSuper && <Button variant="danger" icon="trash" onClick={() => setConfirm({ action: "delete_member", title: "Permanently delete?", message: "This permanently removes the login and member profile. It cannot be undone.", danger: true })}>Delete permanently</Button>}
              </div>
            )}
          </div>
        )}
        {tab === "renewals" && <RenewalsTab member={member} canManage={canManage} />}
        {tab === "history" && <HistoryTab member={member} />}
      </Modal>
      <ConfirmDialog
        open={!!confirm} danger={confirm?.danger} title={confirm?.title ?? ""} message={confirm?.message} loading={busy} confirmLabel="Confirm" onClose={() => setConfirm(null)}
        onConfirm={() => confirm && run({ action: confirm.action, member_id: member.id, ...(confirm.status ? { status: confirm.status } : {}) })}
      />
    </>
  );
}

export default function MembersAdmin() {
  const { can } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [fAccount, setFAccount] = useState("");
  const [fMembership, setFMembership] = useState("");
  const [fCommittee, setFCommittee] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState<Partial<FormState> | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const { data, loading, error, reload } = useAsync(async () => {
    const [members, committees] = await Promise.all([
      unwrap(supabase.from("members").select("*, profiles!inner(*), committees(name)").order("created_at", { ascending: false }).limit(2000)),
      unwrap(supabase.from("committees").select("id,name").order("name")),
    ]);
    return { members: members as Row[], committees: committees as Row[] };
  }, []);

  // Pre-fill from an approved application (account creation stays a separate, explicit step)
  useEffect(() => {
    const app = (location.state as { application?: Row } | null)?.application;
    if (app && can("members.manage")) {
      setCreating({ full_name: app.full_name, email: app.email, contact_number: app.contact_number ?? "", student_number: app.student_number ?? "", college: app.college ?? "", course: app.course ?? "", year_level: app.year_level ?? "" });
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location, navigate, can]);

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (data?.members ?? []).filter((m) => {
      if (!showArchived && m.archived_at) return false;
      if (fAccount && m.profiles.account_status !== fAccount) return false;
      if (fMembership && m.membership_status !== fMembership) return false;
      if (fCommittee && m.committee_id !== fCommittee) return false;
      if (!s) return true;
      return [m.profiles.full_name, m.profiles.email, m.student_number, m.course].some((v) => String(v ?? "").toLowerCase().includes(s));
    });
  }, [data, search, fAccount, fMembership, fCommittee, showArchived]);

  const selectedMember = data?.members.find((m) => m.id === selected) ?? null;

  const columns: Column<Row>[] = [
    { key: "name", header: "Member", primary: true, render: (m) => <div><p className="font-semibold text-stone-900">{m.profiles.full_name}</p><p className="break-all text-xs font-normal text-stone-500">{m.profiles.email}</p></div> },
    { key: "sn", header: "Student no.", render: (m) => m.student_number ?? "—" },
    { key: "com", header: "Committee", render: (m) => m.committees?.name ?? "—" },
    { key: "ms", header: "Membership", render: (m) => <StatusBadge status={m.membership_status} /> },
    { key: "as", header: "Account", render: (m) => <StatusBadge status={m.profiles.account_status} /> },
    { key: "vu", header: "Valid until", hideOnMobile: true, render: (m) => fmtDate(m.valid_until) },
  ];

  const exportCsv = () =>
    downloadCsv("members.csv", rows.map((m) => ({
      full_name: m.profiles.full_name, email: m.profiles.email, contact_number: m.profiles.contact_number, student_number: m.student_number,
      college: m.college, course: m.course, year_level: m.year_level, committee: m.committees?.name, membership_role: m.membership_role,
      membership_status: m.membership_status, account_status: m.profiles.account_status, valid_until: m.valid_until,
    })));

  return (
    <>
      <PageHeader
        title="Member Accounts"
        description="Members cannot register themselves. Create and manage their accounts here — invitations let them set their own passwords."
        actions={<>
          <Button variant="secondary" icon="download" onClick={exportCsv} disabled={!rows.length}>Export CSV</Button>
          {can("members.manage") && <Button icon="plus" onClick={() => setCreating({})}>Create member account</Button>}
        </>}
      />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_repeat(3,11rem)_auto]">
        <div className="flex sm:col-span-2 lg:col-span-1"><SearchInput value={search} onChange={setSearch} placeholder="Search name, email, student no…" /></div>
        <select aria-label="Account status" className={inputCls} value={fAccount} onChange={(e) => setFAccount(e.target.value)}><option value="">Account: all</option>{[...ACCOUNT_STATUSES, "archived"].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
        <select aria-label="Membership status" className={inputCls} value={fMembership} onChange={(e) => setFMembership(e.target.value)}><option value="">Membership: all</option>{MEMBERSHIP_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
        <select aria-label="Committee" className={inputCls} value={fCommittee} onChange={(e) => setFCommittee(e.target.value)}><option value="">Committee: all</option>{data?.committees.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <label className="flex min-h-11 items-center gap-2 text-sm text-stone-700"><input type="checkbox" className="h-4 w-4 accent-crimson-600" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived</label>
      </div>
      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState icon="users" title={data?.members.length ? "No members match your filters" : "No member accounts yet"}>
            {data?.members.length ? "Adjust the search or filters." : can("members.manage") ? "Create the first member account — the member will receive a secure invitation." : "Accounts created by a Membership Officer appear here."}
          </EmptyState>
        ) : (
          <>
            <p className="mb-2 text-sm text-stone-500">{rows.length} member{rows.length === 1 ? "" : "s"}</p>
            <ResponsiveTable rows={rows} columns={columns} rowKey={(m) => m.id} onRowClick={(m) => setSelected(m.id)} actions={(m) => <Button size="sm" variant="secondary" onClick={() => setSelected(m.id)}>View</Button>} />
          </>
        )}
      </QueryState>

      {creating && <MemberForm member={null} committees={data?.committees ?? []} prefill={creating} onClose={() => setCreating(null)} onDone={() => { setCreating(null); reload(); }} />}
      {selectedMember && <MemberDetail member={selectedMember} committees={data?.committees ?? []} onClose={() => setSelected(null)} onChanged={reload} />}
    </>
  );
}
