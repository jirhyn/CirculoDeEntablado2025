import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChangePasswordCard } from "@/components/AccountCards";
import { Badge, Button, Card, EmptyState, inputCls, Modal, PageHeader, QueryState, ResponsiveTable, SearchInput, StatCard, type Column } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { isSupabaseConfigured, supabase, unwrap } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { cn, downloadCsv, fmtDateTime, fmtMoney, label, type Row } from "@/lib/utils";

const count = async (table: string, build: (q: any) => any = (q) => q) => {
  const { count: c } = await build(supabase.from(table).select("id", { count: "exact", head: true }));
  return (c as number | null) ?? 0;
};

export function Dashboard() {
  const { access, can } = useAuth();
  const { data, loading, error, reload } = useAsync(async () => {
    const now = new Date().toISOString();
    const [total, active, inactive, pending, events, productions, films, inquiries, feedback, pendingRenewals] = await Promise.all([
      can("members.view") ? count("members", (q) => q.is("archived_at", null)) : 0,
      can("members.view") ? count("members", (q) => q.is("archived_at", null).eq("membership_status", "active")) : 0,
      can("members.view") ? count("members", (q) => q.is("archived_at", null).in("membership_status", ["inactive", "lapsed"])) : 0,
      can("applications.view") ? count("membership_applications", (q) => q.in("status", ["pending", "needs_info"])) : 0,
      can("events.view") ? count("events", (q) => q.gte("starts_at", now)) : 0,
      can("theater.view") ? count("productions", (q) => q.in("status", ["in_development", "upcoming", "now_showing"])) : 0,
      can("films.view") ? count("films", (q) => q.in("status", ["upcoming", "screening"]).gte("screening_at", now)) : 0,
      can("inquiries.view") ? count("inquiries", (q) => q.eq("status", "new")) : 0,
      can("inquiries.view") ? count("feedback", (q) => q.eq("status", "new")) : 0,
      can("members.view") ? count("membership_renewals", (q) => q.eq("status", "pending")) : 0,
    ]);
    const recent = can("audit.view") ? await unwrap(supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(8)) : [];
    return { total, active, inactive, pending, events, productions, films, inquiries, feedback, pendingRenewals, recent: recent as Row[] };
  }, [access?.permissions.join(",")]);

  useEffect(() => {
    const ch = supabase.channel("dash-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "membership_applications" }, () => reload())
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => reload())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [reload]);

  const tasks = data ? [
    { n: data.pending, text: "membership applications awaiting review", to: "/admin/applications", show: can("applications.view") },
    { n: data.inquiries, text: "new public inquiries", to: "/admin/inquiries", show: can("inquiries.view") },
    { n: data.feedback, text: "new member feedback messages", to: "/admin/inquiries", show: can("inquiries.view") },
    { n: data.pendingRenewals, text: "membership renewals pending", to: "/admin/members", show: can("members.view") },
  ].filter((t) => t.show && t.n > 0) : [];

  const cards = data ? [
    { show: can("members.view"), label: "Total members", value: data.total, icon: "users" as const },
    { show: can("members.view"), label: "Active members", value: data.active, icon: "check" as const },
    { show: can("members.view"), label: "Inactive members", value: data.inactive, icon: "clock" as const },
    { show: can("applications.view"), label: "Pending applications", value: data.pending, icon: "clipboard" as const },
    { show: can("events.view"), label: "Upcoming events", value: data.events, icon: "calendar" as const },
    { show: can("theater.view"), label: "Current productions", value: data.productions, icon: "star" as const },
    { show: can("films.view"), label: "Upcoming screenings", value: data.films, icon: "film" as const },
  ].filter((c) => c.show) : [];

  return (
    <>
      <PageHeader title={`Welcome, ${access?.full_name?.split(" ")[0] ?? "Admin"}`} description={`Signed in as ${access?.roles.filter((r) => r.is_admin).map((r) => r.name).join(", ")}. You only see modules your role permits.`} />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {cards.map((c) => <StatCard key={c.label} {...c} />)}
            </div>
            {cards.length === 0 && <EmptyState icon="lock" title="No dashboard metrics for your role">Use the navigation to open the modules assigned to you.</EmptyState>}
            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <h2 className="font-display text-lg font-bold text-stone-900">Pending tasks</h2>
                {tasks.length ? (
                  <ul className="mt-3 divide-y divide-stone-100">
                    {tasks.map((t) => (
                      <li key={t.text}><Link to={t.to} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm hover:text-crimson-600"><span><strong className="text-stone-900">{t.n}</strong> {t.text}</span><Icon name="chevronRight" className="h-4 w-4 shrink-0" /></Link></li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-sm text-stone-500">Nothing is waiting for you right now.</p>}
              </Card>
              <Card>
                <h2 className="font-display text-lg font-bold text-stone-900">Recent administrative activity</h2>
                {!can("audit.view") ? <p className="mt-3 text-sm text-stone-500">Your role doesn't include audit log access.</p>
                  : data.recent.length ? (
                    <ul className="mt-3 divide-y divide-stone-100">
                      {data.recent.map((l) => (
                        <li key={l.id} className="py-2.5 text-sm"><p className="break-words text-stone-800"><strong>{l.actor_email ?? "System"}</strong> · {label(l.action)} · {label(l.entity_type)}</p><p className="text-xs text-stone-500">{fmtDateTime(l.created_at)}</p></li>
                      ))}
                    </ul>
                  ) : <p className="mt-3 text-sm text-stone-500">No activity recorded yet.</p>}
              </Card>
            </div>
          </div>
        )}
      </QueryState>
    </>
  );
}

function Bars({ title, items, format }: { title: string; items: { label: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <Card>
      <h3 className="font-display text-lg font-bold text-stone-900">{title}</h3>
      {items.length === 0 ? <p className="mt-3 text-sm text-stone-500">No data yet.</p> : (
        <ul className="mt-3 space-y-3">
          {items.map((i) => (
            <li key={i.label}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate text-stone-700">{i.label}</span><span className="shrink-0 font-semibold text-stone-900">{format ? format(i.value) : i.value}</span></div>
              <div className="h-2.5 overflow-hidden rounded-full bg-stone-100" role="img" aria-label={`${i.label}: ${i.value}`}><div className="h-full rounded-full bg-crimson-600" style={{ width: `${(i.value / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const tally = (rows: Row[], key: (r: Row) => string) => {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(key(r), (m.get(key(r)) ?? 0) + 1));
  return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
};

export function Reports() {
  const { can } = useAuth();
  const { data, loading, error, reload } = useAsync(async () => {
    const [members, apps, events, finance] = await Promise.all([
      can("members.view") ? unwrap(supabase.from("members").select("membership_status, archived_at, committees(name)")) : [],
      can("applications.view") ? unwrap(supabase.from("membership_applications").select("status")) : [],
      can("events.view") ? unwrap(supabase.from("events").select("event_type")) : [],
      can("finance.view") ? unwrap(supabase.from("finance_records").select("record_type, amount, record_date, category, description").order("record_date", { ascending: false })) : [],
    ]);
    return { members: members as Row[], apps: apps as Row[], events: events as Row[], finance: finance as Row[] };
  }, []);

  const fin = useMemo(() => {
    const rows = data?.finance ?? [];
    const income = rows.filter((r) => r.record_type === "income").reduce((s, r) => s + Number(r.amount), 0);
    const expense = rows.filter((r) => r.record_type === "expense").reduce((s, r) => s + Number(r.amount), 0);
    const byMonth = new Map<string, number>();
    rows.forEach((r) => { const k = String(r.record_date).slice(0, 7); byMonth.set(k, (byMonth.get(k) ?? 0) + (r.record_type === "income" ? 1 : -1) * Number(r.amount)); });
    return { income, expense, net: income - expense, months: [...byMonth.entries()].sort().slice(-6).map(([label, value]) => ({ label, value: Math.abs(value) })) };
  }, [data]);

  return (
    <>
      <PageHeader title="Reports & analytics" description="Live figures from the database, limited to the modules your role can view." />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {data && (
          <div className="grid gap-4 lg:grid-cols-2">
            {can("members.view") && <Bars title="Members by membership status" items={tally(data.members.filter((m) => !m.archived_at), (m) => label(m.membership_status))} />}
            {can("members.view") && <Bars title="Members by committee" items={tally(data.members.filter((m) => !m.archived_at), (m) => m.committees?.name ?? "No committee")} />}
            {can("applications.view") && <Bars title="Applications by status" items={tally(data.apps, (a) => label(a.status))} />}
            {can("events.view") && <Bars title="Events by type" items={tally(data.events, (e) => label(e.event_type))} />}
            {can("finance.view") && (
              <>
                <Card>
                  <div className="flex items-center justify-between gap-3"><h3 className="font-display text-lg font-bold text-stone-900">Finance summary</h3>
                    <Button size="sm" variant="secondary" icon="download" disabled={!data.finance.length} onClick={() => downloadCsv("finance.csv", data.finance)}>CSV</Button></div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-emerald-50 p-2"><dt className="text-xs text-emerald-800">Income</dt><dd className="break-words text-sm font-bold text-emerald-900 sm:text-base">{fmtMoney(fin.income)}</dd></div>
                    <div className="rounded-lg bg-red-50 p-2"><dt className="text-xs text-red-800">Expenses</dt><dd className="break-words text-sm font-bold text-red-900 sm:text-base">{fmtMoney(fin.expense)}</dd></div>
                    <div className="rounded-lg bg-stone-100 p-2"><dt className="text-xs text-stone-600">Net</dt><dd className="break-words text-sm font-bold text-stone-900 sm:text-base">{fmtMoney(fin.net)}</dd></div>
                  </dl>
                </Card>
                <Bars title="Net movement by month (absolute)" items={fin.months} format={fmtMoney} />
              </>
            )}
          </div>
        )}
      </QueryState>
    </>
  );
}

export function AuditLogs() {
  const [search, setSearch] = useState("");
  const [entity, setEntity] = useState("");
  const [open, setOpen] = useState<Row | null>(null);
  const { data, loading, error, reload } = useAsync(() => unwrap(supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(500)) as Promise<Row[]>, []);
  const entities = useMemo(() => [...new Set((data ?? []).map((l) => l.entity_type))].sort(), [data]);
  const rows = (data ?? []).filter((l) => (!entity || l.entity_type === entity) && (!search || `${l.actor_email} ${l.action} ${l.entity_type} ${l.entity_id}`.toLowerCase().includes(search.toLowerCase())));
  const columns: Column<Row>[] = [
    { key: "t", header: "When", primary: true, render: (l) => fmtDateTime(l.created_at) },
    { key: "a", header: "Actor", render: (l) => <span className="break-all">{l.actor_email ?? "System"}</span> },
    { key: "ac", header: "Action", render: (l) => <Badge tone="blue">{label(l.action)}</Badge> },
    { key: "e", header: "Record", render: (l) => label(l.entity_type) },
  ];
  return (
    <>
      <PageHeader title="Audit logs" description="A read-only trail of administrative changes. Entries cannot be edited or deleted from the application." />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <SearchInput value={search} onChange={setSearch} placeholder="Search actor, action, record…" />
        <select aria-label="Record type" className={inputCls + " sm:w-52"} value={entity} onChange={(e) => setEntity(e.target.value)}><option value="">Record: all</option>{entities.map((e) => <option key={e} value={e}>{label(e)}</option>)}</select>
      </div>
      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length ? <ResponsiveTable rows={rows} columns={columns} rowKey={(l) => l.id} onRowClick={setOpen} actions={(l) => <Button size="sm" variant="secondary" onClick={() => setOpen(l)}>Details</Button>} /> : <EmptyState icon="book" title="No log entries" />}
      </QueryState>
      <Modal open={!!open} onClose={() => setOpen(null)} title="Audit entry" size="lg" footer={<Button variant="secondary" onClick={() => setOpen(null)}>Close</Button>}>
        {open && (
          <>
            <p className="text-sm text-stone-700"><strong>{open.actor_email ?? "System"}</strong> · {label(open.action)} · {label(open.entity_type)}</p>
            <p className="mb-3 text-xs text-stone-500">{fmtDateTime(open.created_at)} · Record {open.entity_id ?? "—"}</p>
            <pre className="max-h-[50dvh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-ink-900 p-3 text-xs text-stone-100">{JSON.stringify(open.details, null, 2)}</pre>
          </>
        )}
      </Modal>
    </>
  );
}

export function AdminSettings() {
  const { access } = useAuth();
  return (
    <>
      <PageHeader title="Settings" description="Your administrator account and system status." />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <h2 className="font-display text-lg font-bold text-stone-900">My account</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div><dt className="text-xs text-stone-500">Name</dt><dd className="font-medium">{access?.full_name}</dd></div>
              <div><dt className="text-xs text-stone-500">Email</dt><dd className="break-all font-medium">{access?.email}</dd></div>
              <div><dt className="text-xs text-stone-500">Roles</dt><dd className="mt-1 flex flex-wrap gap-1.5">{access?.roles.map((r) => <Badge key={r.key} tone={r.is_admin ? "gold" : "gray"}>{r.name}</Badge>)}</dd></div>
            </dl>
          </Card>
          <Card>
            <h2 className="font-display text-lg font-bold text-stone-900">My permissions</h2>
            <p className="mt-1 text-xs text-stone-500">Assigned by your role(s). Enforced by the database.</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">{access?.permissions.map((p) => <li key={p} className={cn("rounded-md bg-stone-100 px-2 py-1 text-xs text-stone-700")}>{p}</li>)}</ul>
          </Card>
        </div>
        <div className="space-y-6">
          <ChangePasswordCard />
          <Card>
            <h2 className="font-display text-lg font-bold text-stone-900">System status</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li className="flex items-center justify-between gap-3"><span>Supabase connection</span><Badge tone={isSupabaseConfigured ? "green" : "red"}>{isSupabaseConfigured ? "Configured" : "Missing env vars"}</Badge></li>
              <li className="flex items-center justify-between gap-3"><span>Member account creation</span><span className="text-xs text-stone-500">Edge Function · member-admin</span></li>
            </ul>
            <p className="mt-3 text-xs text-stone-500">Invitation emails require SMTP to be configured in Supabase Authentication settings. If it is not, account creation reports the problem instead of pretending an email was sent.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
