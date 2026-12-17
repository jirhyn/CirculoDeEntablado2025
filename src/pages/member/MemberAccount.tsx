import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { ChangePasswordCard } from "@/components/AccountCards";
import { Avatar } from "@/components/PortalLayout";
import { Alert, Button, Card, EmptyState, Field, inputCls, PageHeader, QueryState, StatusBadge, useToast } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { errorMessage, supabase, unwrap } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { cn, fmtDate, fmtDateTime, fmtMoney, label, type Row } from "@/lib/utils";

export function useMyMember() {
  const { session } = useAuth();
  return useAsync(async () => {
    const m = await unwrap(supabase.from("members").select("*, profiles(*), committees(name)").eq("user_id", session!.user.id).maybeSingle());
    return m as Row | null;
  }, [session?.user.id]);
}

export function MemberDashboard() {
  const { access } = useAuth();
  const toast = useToast();
  const me = useMyMember();
  const { data, loading, error, reload } = useAsync(async () => {
    const now = new Date().toISOString();
    const [events, rehearsals, assignments, announcements, notifications] = await Promise.all([
      unwrap(supabase.from("events").select("*").eq("is_published", true).gte("starts_at", now).order("starts_at").limit(5)),
      unwrap(supabase.from("events").select("*").eq("is_published", true).eq("event_type", "rehearsal").gte("starts_at", now).order("starts_at").limit(4)),
      unwrap(supabase.from("assignments").select("*, productions(title)").eq("member_id", access!.member_id!).neq("status", "done").order("due_date", { ascending: true, nullsFirst: false })),
      unwrap(supabase.from("announcements").select("*").eq("is_published", true).lte("published_at", now).order("published_at", { ascending: false }).limit(3)),
      unwrap(supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(8)),
    ]);
    return { events: events as Row[], rehearsals: rehearsals as Row[], assignments: assignments as Row[], announcements: announcements as Row[], notifications: notifications as Row[] };
  }, [access?.member_id]);

  useEffect(() => {
    const ch = supabase.channel("member-dash")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => reload())
      .on("postgres_changes", { event: "*", schema: "public", table: "announcements" }, () => reload())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [reload]);

  const markRead = async (id?: string) => {
    const q = supabase.from("notifications").update({ read_at: new Date().toISOString() });
    const { error: err } = id ? await q.eq("id", id) : await q.is("read_at", null);
    if (err) return toast("error", errorMessage(new Error(err.message)));
    reload();
  };

  const m = me.data;
  return (
    <>
      <PageHeader title={`Welcome, ${access?.full_name?.split(" ")[0] ?? "member"}`} description="Here's what's happening in Circulo De Entablado." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex items-center gap-4 lg:col-span-2">
          <Avatar name={access?.full_name} url={access?.avatar_url} size="h-16 w-16 text-xl" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl font-bold text-stone-900">{access?.full_name}</p>
            <p className="truncate text-sm text-stone-600">{m ? `${m.membership_role}${m.committees?.name ? " · " + m.committees.name : ""}` : "Member"}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2"><StatusBadge status={access?.membership_status} />{m?.valid_until && <span className="text-xs text-stone-500">Valid until {fmtDate(m.valid_until)}</span>}</div>
          </div>
          <Link to="/member/profile" className="hidden min-h-10 items-center rounded-lg bg-stone-100 px-3 text-sm font-semibold hover:bg-stone-200 sm:inline-flex">View profile</Link>
        </Card>
        <Link to="/member/membership" className="flex items-center gap-3 rounded-xl border border-gold-400/40 bg-ink-900 p-4 text-white shadow-sm hover:bg-ink-800">
          <Icon name="grid" className="h-8 w-8 text-gold-300" /><div><p className="font-semibold">Membership QR code</p><p className="text-xs text-white/60">Show your digital membership pass</p></div>
        </Link>
      </div>

      <div className="mt-6">
        <QueryState loading={loading} error={error} onRetry={reload}>
          {data && (
            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">Pending responsibilities</h2><Link className="text-sm font-semibold text-crimson-600" to="/member/roles">All</Link></div>
                {data.assignments.length ? (
                  <ul className="mt-3 divide-y divide-stone-100">{data.assignments.map((a) => <li key={a.id} className="py-2.5"><p className="text-sm font-medium text-stone-900">{a.title}</p><p className="text-xs text-stone-500">{label(a.kind)}{a.productions?.title ? ` · ${a.productions.title}` : ""}{a.due_date ? ` · due ${fmtDate(a.due_date)}` : ""}</p></li>)}</ul>
                ) : <p className="mt-3 text-sm text-stone-500">No outstanding responsibilities. 🎭</p>}
              </Card>
              <Card>
                <div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">Upcoming activities</h2><Link className="text-sm font-semibold text-crimson-600" to="/member/calendar">Calendar</Link></div>
                {data.events.length ? (
                  <ul className="mt-3 divide-y divide-stone-100">{data.events.map((e) => <li key={e.id} className="py-2.5"><p className="text-sm font-medium text-stone-900">{e.title}</p><p className="text-xs text-stone-500">{label(e.event_type)} · {fmtDateTime(e.starts_at)}{e.venue ? ` · ${e.venue}` : ""}</p></li>)}</ul>
                ) : <p className="mt-3 text-sm text-stone-500">No upcoming activities scheduled.</p>}
              </Card>
              <Card>
                <div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">Rehearsal schedule</h2><Link className="text-sm font-semibold text-crimson-600" to="/member/rehearsals">All</Link></div>
                {data.rehearsals.length ? (
                  <ul className="mt-3 divide-y divide-stone-100">{data.rehearsals.map((e) => <li key={e.id} className="py-2.5"><p className="text-sm font-medium text-stone-900">{e.title}</p><p className="text-xs text-stone-500">{fmtDateTime(e.starts_at)}{e.venue ? ` · ${e.venue}` : ""}</p></li>)}</ul>
                ) : <p className="mt-3 text-sm text-stone-500">No rehearsals scheduled.</p>}
              </Card>
              <Card>
                <div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">Announcements</h2><Link className="text-sm font-semibold text-crimson-600" to="/member/announcements">All</Link></div>
                {data.announcements.length ? (
                  <ul className="mt-3 divide-y divide-stone-100">{data.announcements.map((a) => <li key={a.id} className="py-2.5"><p className="text-sm font-medium text-stone-900">{a.title}</p><p className="line-clamp-2 text-xs text-stone-500">{a.body}</p></li>)}</ul>
                ) : <p className="mt-3 text-sm text-stone-500">No announcements yet.</p>}
              </Card>
              <Card className="xl:col-span-2">
                <div className="flex items-center justify-between gap-3"><h2 className="font-display text-lg font-bold">Notifications</h2>
                  {data.notifications.some((n) => !n.read_at) && <Button size="sm" variant="secondary" onClick={() => markRead()}>Mark all read</Button>}</div>
                {data.notifications.length ? (
                  <ul className="mt-3 divide-y divide-stone-100">
                    {data.notifications.map((n) => (
                      <li key={n.id} className="flex items-start gap-3 py-2.5">
                        <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", n.read_at ? "bg-stone-300" : "bg-crimson-600")} aria-label={n.read_at ? "Read" : "Unread"} />
                        <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium text-stone-900">{n.title}</p>{n.body && <p className="line-clamp-2 text-xs text-stone-500">{n.body}</p>}<p className="text-xs text-stone-400">{fmtDateTime(n.created_at)}</p></div>
                        {!n.read_at && <button onClick={() => markRead(n.id)} className="min-h-10 shrink-0 px-2 text-xs font-semibold text-crimson-600">Mark read</button>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-sm text-stone-500">You're all caught up.</p>}
              </Card>
            </div>
          )}
        </QueryState>
      </div>
    </>
  );
}

export function MemberProfile() {
  const { access, session, refreshAccess } = useAuth();
  const toast = useToast();
  const { data: m, loading, error, reload } = useMyMember();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => { if (m) { setName(m.profiles.full_name); setPhone(m.profiles.contact_number ?? ""); } }, [m]);

  const save = async () => {
    if (name.trim().length < 2) return toast("error", "Enter your full name.");
    setBusy(true);
    const { error: err } = await supabase.from("profiles").update({ full_name: name.trim(), contact_number: phone.trim() || null }).eq("id", session!.user.id);
    setBusy(false);
    if (err) return toast("error", errorMessage(new Error(err.message)));
    toast("success", "Profile updated.");
    await refreshAccess();
    reload();
  };

  const upload = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast("error", "Choose a JPG, PNG or WebP image.");
    if (file.size > 3 * 1024 * 1024) return toast("error", "Image must be 3 MB or smaller.");
    setUploading(true);
    const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${session!.user.id}/avatar-${Date.now()}.${ext}`;
    const up = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type });
    if (up.error) { setUploading(false); return toast("error", errorMessage(new Error(up.error.message))); }
    const url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    const { error: err } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", session!.user.id);
    setUploading(false);
    if (err) return toast("error", errorMessage(new Error(err.message)));
    toast("success", "Profile picture updated.");
    await refreshAccess();
    reload();
  };

  const info = (k: string, v?: string | null) => <div className="rounded-lg bg-stone-50 p-3"><dt className="text-xs text-stone-500">{k}</dt><dd className="mt-0.5 break-words text-sm font-medium text-stone-900">{v || "—"}</dd></div>;

  return (
    <>
      <PageHeader title="My profile" description="Update your contact details. Records managed by officers (student number, course, committee) can only be changed by an administrator." />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {m && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="flex items-center gap-4">
                <Avatar name={access?.full_name} url={access?.avatar_url} size="h-20 w-20 text-2xl" />
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-stone-100 px-3 text-sm font-semibold hover:bg-stone-200">
                  <Icon name="upload" className="h-4 w-4" />{uploading ? "Uploading…" : "Upload picture"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              </div>
              <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
                <Field label="Full name" htmlFor="pf-name" required><input id="pf-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
                <Field label="Contact number" htmlFor="pf-phone"><input id="pf-phone" type="tel" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} /></Field>
                <Field label="Email" htmlFor="pf-email" hint="Your login email is managed by administrators."><input id="pf-email" className={inputCls} value={m.profiles.email} disabled /></Field>
                <Button type="submit" loading={busy}>Save changes</Button>
              </form>
            </Card>
            <Card>
              <h2 className="font-display text-lg font-bold">Membership record</h2>
              <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                {info("Student number", m.student_number)}{info("Year level", m.year_level)}{info("College / Department", m.college)}{info("Course", m.course)}
                {info("Committee", m.committees?.name)}{info("Membership role", m.membership_role)}
              </dl>
            </Card>
          </div>
        )}
      </QueryState>
    </>
  );
}

export function MemberMembership() {
  const { data: m, loading, error, reload } = useMyMember();
  const extra = useAsync(async () => {
    if (!m) return null;
    const [history, renewals] = await Promise.all([
      unwrap(supabase.from("membership_history").select("*").eq("member_id", m.id).order("created_at", { ascending: false }).limit(30)),
      unwrap(supabase.from("membership_renewals").select("*").eq("member_id", m.id).order("created_at", { ascending: false })),
    ]);
    return { history: history as Row[], renewals: renewals as Row[] };
  }, [m?.id]);

  return (
    <>
      <PageHeader title="Membership" description="Your membership status, committee and digital pass." />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {m && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
            <Card className="text-center">
              <p className="font-display text-lg font-bold text-stone-900">{m.profiles.full_name}</p>
              <p className="text-sm text-stone-500">{m.membership_role}</p>
              <div className="mx-auto mt-4 w-fit rounded-xl border border-stone-200 bg-white p-3">
                <QRCodeSVG value={`CE-MEMBER:${m.qr_token}`} size={176} level="M" marginSize={1} aria-label="Membership QR code" />
              </div>
              <p className="mt-3 text-xs text-stone-500">Show this code at rehearsals and events. Keep it private.</p>
              <div className="mt-3 flex justify-center"><StatusBadge status={m.membership_status} /></div>
            </Card>
            <div className="space-y-6">
              <Card>
                <h2 className="font-display text-lg font-bold">Membership details</h2>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <div><dt className="text-xs text-stone-500">Status</dt><dd><StatusBadge status={m.membership_status} /></dd></div>
                  <div><dt className="text-xs text-stone-500">Committee</dt><dd className="font-medium">{m.committees?.name ?? "—"}</dd></div>
                  <div><dt className="text-xs text-stone-500">Member since</dt><dd className="font-medium">{fmtDate(m.member_since)}</dd></div>
                  <div><dt className="text-xs text-stone-500">Valid until</dt><dd className="font-medium">{fmtDate(m.valid_until)}</dd></div>
                </dl>
              </Card>
              <Card>
                <h2 className="font-display text-lg font-bold">Renewals</h2>
                <QueryState loading={extra.loading} error={extra.error} onRetry={extra.reload}>
                  {extra.data?.renewals.length ? <ul className="mt-3 divide-y divide-stone-100">{extra.data.renewals.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span><strong>{r.school_year}</strong><span className="block text-xs text-stone-500">{fmtMoney(r.amount)} · until {fmtDate(r.valid_until)}</span></span><StatusBadge status={r.status} /></li>)}</ul> : <p className="mt-3 text-sm text-stone-500">No renewals recorded yet.</p>}
                </QueryState>
              </Card>
              <Card>
                <h2 className="font-display text-lg font-bold">Membership history</h2>
                {extra.data?.history.length ? <ol className="mt-3 space-y-3 border-l border-stone-200 pl-4">{extra.data.history.map((h) => <li key={h.id} className="relative"><span className="absolute -left-[1.3rem] top-1.5 h-2.5 w-2.5 rounded-full bg-crimson-600" /><p className="text-sm font-medium">{h.description}</p><p className="text-xs text-stone-500">{fmtDateTime(h.created_at)}</p></li>)}</ol> : <p className="mt-3 text-sm text-stone-500">No history yet.</p>}
              </Card>
            </div>
          </div>
        )}
        {!loading && !m && <EmptyState icon="user" title="No membership record found" />}
      </QueryState>
    </>
  );
}

function Toggle({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label htmlFor={id} className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-1 text-sm text-stone-800">
      <span>{children}</span>
      <input id={id} type="checkbox" role="switch" className="h-6 w-6 shrink-0 accent-crimson-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function MemberSettings() {
  const { session } = useAuth();
  const toast = useToast();
  const { data: m, loading, error, reload } = useMyMember();
  const [notif, setNotif] = useState({ announcements: true, events: true, assignments: true });
  const [priv, setPriv] = useState({ show_in_directory: true, show_contact: false });
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (m) { setNotif({ ...notif, ...m.profiles.notification_prefs }); setPriv({ ...priv, ...m.profiles.privacy_prefs }); } /* eslint-disable-next-line */ }, [m]);

  const save = async () => {
    setBusy(true);
    const { error: err } = await supabase.from("profiles").update({ notification_prefs: notif, privacy_prefs: priv }).eq("id", session!.user.id);
    setBusy(false);
    if (err) return toast("error", errorMessage(new Error(err.message)));
    toast("success", "Preferences saved.");
    reload();
  };

  return (
    <>
      <PageHeader title="Settings" description="Notifications, privacy and password." />
      <QueryState loading={loading} error={error} onRetry={reload}>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <Card>
              <h2 className="font-display text-lg font-bold">Notifications</h2>
              <div className="mt-2 divide-y divide-stone-100">
                <Toggle id="n1" checked={notif.announcements} onChange={(v) => setNotif({ ...notif, announcements: v })}>New announcements</Toggle>
                <Toggle id="n2" checked={notif.events} onChange={(v) => setNotif({ ...notif, events: v })}>Events and schedules</Toggle>
                <Toggle id="n3" checked={notif.assignments} onChange={(v) => setNotif({ ...notif, assignments: v })}>New assignments</Toggle>
              </div>
            </Card>
            <Card>
              <h2 className="font-display text-lg font-bold">Privacy</h2>
              <div className="mt-2 divide-y divide-stone-100">
                <Toggle id="p1" checked={priv.show_in_directory} onChange={(v) => setPriv({ ...priv, show_in_directory: v })}>Appear in the member directory</Toggle>
                <Toggle id="p2" checked={priv.show_contact} onChange={(v) => setPriv({ ...priv, show_contact: v })}>Show my email and phone to other members</Toggle>
              </div>
              <Button className="mt-4" loading={busy} onClick={save}>Save preferences</Button>
            </Card>
          </div>
          <ChangePasswordCard />
        </div>
      </QueryState>
      <Alert tone="info" className="mt-6">Need to change your email, committee or membership details? Contact a Membership Officer.</Alert>
    </>
  );
}
