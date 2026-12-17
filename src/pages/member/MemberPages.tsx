import { useMemo, useState, type FormEvent } from "react";
import { Calendar, EventLine } from "@/components/Calendar";
import { GalleryGrid } from "@/pages/public/Community";
import { Alert, Badge, Button, Card, EmptyState, Field, inputCls, PageHeader, QueryState, SearchInput, StatusBadge, Tabs, useToast } from "@/components/ui";
import { Avatar } from "@/components/PortalLayout";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { errorMessage, safeRpc, supabase, unwrap } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { cn, fmtDate, fmtDateTime, label, safeUrl, type Row } from "@/lib/utils";

const upcomingFirst = (rows: Row[]) => {
  const now = Date.now();
  return [...rows].sort((a, b) => {
    const pa = new Date(a.starts_at).getTime() < now, pb = new Date(b.starts_at).getTime() < now;
    if (pa !== pb) return pa ? 1 : -1;
    return pa ? b.starts_at.localeCompare(a.starts_at) : a.starts_at.localeCompare(b.starts_at);
  });
};

function useEvents(types?: string[]) {
  return useAsync(async () => {
    let q = supabase.from("events").select("*").eq("is_published", true).order("starts_at", { ascending: true });
    if (types) q = q.in("event_type", types);
    return (await unwrap(q)) as Row[];
  }, [types?.join(",")]);
}

export function MemberCalendar() {
  const { data, loading, error, reload } = useEvents();
  return (
    <>
      <PageHeader title="Events calendar" description="Public and members-only activities in one place." />
      <QueryState loading={loading} error={error} onRetry={reload}><Calendar events={data ?? []} renderEvent={(e) => <EventLine ev={e} />} /></QueryState>
    </>
  );
}

function AssignmentCard({ a, onChanged }: { a: Row; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const change = async (status: string) => {
    setBusy(true);
    const { error } = await safeRpc("set_my_assignment_status", { aid: a.id, new_status: status });
    setBusy(false);
    if (error) return toast("error", errorMessage(new Error(error.message)));
    onChanged();
  };
  return (
    <li className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><p className="break-words font-semibold text-stone-900">{a.title}</p><p className="text-xs text-stone-500">{label(a.kind)}{a.productions?.title ? ` · ${a.productions.title}` : ""}{a.due_date ? ` · due ${fmtDate(a.due_date)}` : ""}</p></div>
        <StatusBadge status={a.status} />
      </div>
      {a.description && <p className="mt-2 whitespace-pre-line break-words text-sm text-stone-600">{a.description}</p>}
      <div className="mt-3 flex items-center gap-2"><label className="text-xs text-stone-500" htmlFor={`as-${a.id}`}>Update status</label>
        <select id={`as-${a.id}`} disabled={busy} className={inputCls + " max-w-44"} value={a.status} onChange={(e) => change(e.target.value)}>
          <option value="pending">Pending</option><option value="in_progress">In progress</option><option value="done">Done</option>
        </select></div>
    </li>
  );
}

function useAssignments(kinds?: string[]) {
  const { access } = useAuth();
  return useAsync(async () => {
    let q = supabase.from("assignments").select("*, productions(title)").eq("member_id", access!.member_id!).order("created_at", { ascending: false });
    if (kinds) q = q.in("kind", kinds);
    return (await unwrap(q)) as Row[];
  }, [access?.member_id, kinds?.join(",")]);
}

export function MemberRoles() {
  const { data, loading, error, reload } = useAssignments(["production_role", "task"]);
  return (
    <>
      <PageHeader title="My roles & responsibilities" description="Production roles and tasks assigned to you by the officers." />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {data?.length ? <ul className="grid gap-3 md:grid-cols-2">{data.map((a) => <AssignmentCard key={a.id} a={a} onChanged={reload} />)}</ul> : <EmptyState icon="star" title="No roles assigned yet">When officers assign you a role or task it will show up here.</EmptyState>}
      </QueryState>
    </>
  );
}

function EventList({ title, description, types, extra }: { title: string; description: string; types: string[]; extra?: React.ReactNode }) {
  const { data, loading, error, reload } = useEvents(types);
  const list = useMemo(() => upcomingFirst(data ?? []), [data]);
  return (
    <>
      <PageHeader title={title} description={description} />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {list.length ? <ul className="grid gap-3 lg:grid-cols-2">{list.map((e) => <li key={e.id} className={new Date(e.starts_at) < new Date() ? "opacity-60" : ""}><EventLine ev={e} /></li>)}</ul> : <EmptyState icon="calendar" title={`No ${title.toLowerCase()} scheduled`} />}
      </QueryState>
      {extra}
    </>
  );
}

export const MemberRehearsals = () => <EventList title="Rehearsals" description="Your rehearsal schedule — past sessions are dimmed." types={["rehearsal"]} />;
export const MemberWorkshops = () => <EventList title="Workshops" description="Training sessions and workshops." types={["workshop"]} />;

export function MemberAuditions() {
  const { data, loading, error, reload } = useAssignments(["production_role"]);
  return (
    <EventList title="Auditions" description="Audition calls and casting. Your confirmed casting appears below and in My Roles." types={["audition"]}
      extra={
        <div className="mt-8">
          <h2 className="mb-3 font-display text-xl font-bold text-stone-900">My casting</h2>
          <QueryState loading={loading} error={error} onRetry={reload}>
            {data?.length ? <ul className="grid gap-3 md:grid-cols-2">{data.map((a) => <AssignmentCard key={a.id} a={a} onChanged={reload} />)}</ul> : <p className="text-sm text-stone-500">No casting results for you yet.</p>}
          </QueryState>
        </div>
      } />
  );
}

export function MemberVolunteer() {
  const { data, loading, error, reload } = useAssignments(["volunteer"]);
  return (
    <EventList title="Volunteer duties" description="Volunteer calls and the duties assigned to you." types={["volunteer"]}
      extra={
        <div className="mt-8">
          <h2 className="mb-3 font-display text-xl font-bold text-stone-900">My volunteer assignments</h2>
          <QueryState loading={loading} error={error} onRetry={reload}>
            {data?.length ? <ul className="grid gap-3 md:grid-cols-2">{data.map((a) => <AssignmentCard key={a.id} a={a} onChanged={reload} />)}</ul> : <p className="text-sm text-stone-500">No volunteer duties assigned yet.</p>}
          </QueryState>
        </div>
      } />
  );
}

export function MemberActivities() {
  const { access } = useAuth();
  const [tab, setTab] = useState<"upcoming" | "assignments" | "attendance">("upcoming");
  const events = useEvents();
  const assignments = useAssignments();
  const attendance = useAsync(async () => (await unwrap(supabase.from("attendance").select("status, created_at, events(title, starts_at, event_type)").eq("member_id", access!.member_id!).order("created_at", { ascending: false }).limit(100))) as Row[], [access?.member_id]);
  const upcoming = (events.data ?? []).filter((e) => new Date(e.starts_at) >= new Date());
  const att = attendance.data ?? [];
  const present = att.filter((a) => a.status === "present").length;

  return (
    <>
      <PageHeader title="Activities" description="Everything you're involved in: schedule, responsibilities and attendance." />
      <Tabs tabs={[{ id: "upcoming", label: "Upcoming" }, { id: "assignments", label: "Responsibilities" }, { id: "attendance", label: "Attendance" }]} value={tab} onChange={setTab} />
      {tab === "upcoming" && <QueryState loading={events.loading} error={events.error} onRetry={events.reload}>{upcoming.length ? <ul className="grid gap-3 lg:grid-cols-2">{upcoming.map((e) => <li key={e.id}><EventLine ev={e} /></li>)}</ul> : <EmptyState icon="calendar" title="Nothing scheduled" />}</QueryState>}
      {tab === "assignments" && <QueryState loading={assignments.loading} error={assignments.error} onRetry={assignments.reload}>{assignments.data?.length ? <ul className="grid gap-3 md:grid-cols-2">{assignments.data.map((a) => <AssignmentCard key={a.id} a={a} onChanged={assignments.reload} />)}</ul> : <EmptyState icon="list" title="No responsibilities assigned" />}</QueryState>}
      {tab === "attendance" && (
        <QueryState loading={attendance.loading} error={attendance.error} onRetry={attendance.reload}>
          {att.length ? (
            <>
              <p className="mb-3 text-sm text-stone-600">Present at <strong>{present}</strong> of <strong>{att.length}</strong> recorded sessions.</p>
              <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">{att.map((a, i) => <li key={i} className="flex items-center justify-between gap-3 p-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium text-stone-900">{a.events?.title}</span><span className="text-xs text-stone-500">{fmtDateTime(a.events?.starts_at)}</span></span><StatusBadge status={a.status} /></li>)}</ul>
            </>
          ) : <EmptyState icon="check" title="No attendance recorded yet" />}
        </QueryState>
      )}
    </>
  );
}

export function MemberAnnouncements() {
  const { data, loading, error, reload } = useAsync(async () => (await unwrap(supabase.from("announcements").select("*").eq("is_published", true).lte("published_at", new Date().toISOString()).order("is_pinned", { ascending: false }).order("published_at", { ascending: false }))) as Row[], []);
  return (
    <>
      <PageHeader title="Announcements" description="Public news and member-only updates." />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {data?.length ? (
          <ul className="space-y-3">{data.map((a) => (
            <li key={a.id}><Card>
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500"><span>{fmtDate(a.published_at)}</span>{a.audience === "members" && <Badge tone="gold">Members only</Badge>}{a.is_pinned && <Badge tone="blue">Pinned</Badge>}</div>
              <h2 className="mt-1 break-words font-display text-lg font-bold text-stone-900">{a.title}</h2>
              <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-stone-700">{a.body}</p>
            </Card></li>
          ))}</ul>
        ) : <EmptyState icon="megaphone" title="No announcements yet" />}
      </QueryState>
    </>
  );
}

export function MemberDirectory() {
  const [search, setSearch] = useState("");
  const [committee, setCommittee] = useState("");
  const { data, loading, error, reload } = useAsync(async () => {
    const { data, error } = await safeRpc("member_directory");
    if (error) throw new Error(error.message);
    return (data ?? []) as Row[];
  }, []);
  const committees = useMemo(() => [...new Set((data ?? []).map((m) => m.committee).filter(Boolean))] as string[], [data]);
  const rows = (data ?? []).filter((m) => (!committee || m.committee === committee) && (!search || `${m.full_name} ${m.course ?? ""}`.toLowerCase().includes(search.toLowerCase())));
  return (
    <>
      <PageHeader title="Member directory" description="Fellow members who chose to be listed. Contact details only appear when a member opts in." />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row"><SearchInput value={search} onChange={setSearch} placeholder="Search members…" />
        <select aria-label="Committee" className={inputCls + " sm:w-52"} value={committee} onChange={(e) => setCommittee(e.target.value)}><option value="">Committee: all</option>{committees.map((c) => <option key={c}>{c}</option>)}</select></div>
      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length ? (
          <ul className="grid gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{rows.map((m) => (
            <li key={m.member_id} className="flex gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
              <Avatar name={m.full_name} url={m.avatar_url} size="h-12 w-12" />
              <div className="min-w-0"><p className="truncate font-semibold text-stone-900">{m.full_name}</p><p className="truncate text-xs text-stone-500">{m.membership_role}{m.committee ? ` · ${m.committee}` : ""}</p>
                {(m.course || m.year_level) && <p className="truncate text-xs text-stone-500">{[m.course, m.year_level].filter(Boolean).join(" · ")}</p>}
                {m.email && <a href={`mailto:${m.email}`} className="block truncate text-xs text-crimson-600 underline">{m.email}</a>}{m.contact_number && <p className="truncate text-xs text-stone-600">{m.contact_number}</p>}</div>
            </li>))}</ul>
        ) : <EmptyState icon="users" title="No members to show" />}
      </QueryState>
    </>
  );
}

export function MemberResources({ categories, title, description }: { categories: string[]; title: string; description: string }) {
  const [cat, setCat] = useState("all");
  const { data, loading, error, reload } = useAsync(async () => (await unwrap(supabase.from("resources").select("*").eq("is_published", true).in("category", categories).order("created_at", { ascending: false }))) as Row[], [categories.join(",")]);
  const rows = (data ?? []).filter((r) => cat === "all" || r.category === cat);
  return (
    <>
      <PageHeader title={title} description={description} />
      {categories.length > 1 && <Tabs tabs={[{ id: "all", label: "All" }, ...categories.map((c) => ({ id: c, label: c === "minutes" ? "Meeting minutes" : label(c) + "s" }))]} value={cat} onChange={setCat} />}
      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length ? (
          <ul className="grid gap-3 md:grid-cols-2">{rows.map((r) => (
            <li key={r.id} className="flex items-start gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-crimson-600/10 text-crimson-600"><Icon name="file" /></span>
              <div className="min-w-0 flex-1"><p className="break-words font-semibold text-stone-900">{r.title}</p><p className="text-xs text-stone-500">{label(r.category)} · {fmtDate(r.created_at)}</p>{r.description && <p className="mt-1 break-words text-sm text-stone-600">{r.description}</p>}
                {safeUrl(r.url) && <a href={safeUrl(r.url)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-crimson-600 hover:underline">Open <Icon name="external" className="h-3.5 w-3.5" /></a>}</div>
            </li>))}</ul>
        ) : <EmptyState icon="file" title="Nothing here yet" />}
      </QueryState>
    </>
  );
}

export function MemberGallery() {
  const { data, loading, error, reload } = useAsync(async () => (await unwrap(supabase.from("gallery_items").select("*").eq("is_published", true).order("created_at", { ascending: false }))) as Row[], []);
  return (
    <>
      <PageHeader title="Member gallery" description="Photos from rehearsals, productions and member events." />
      <QueryState loading={loading} error={error} onRetry={reload}>{data?.length ? <GalleryGrid items={data} dark={false} /> : <EmptyState icon="image" title="No photos yet" />}</QueryState>
    </>
  );
}

export function MemberFeedback() {
  const { access } = useAuth();
  const toast = useToast();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useAsync(async () => (await unwrap(supabase.from("feedback").select("*").order("created_at", { ascending: false }))) as Row[], []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 2 || message.trim().length < 5) return toast("error", "Please add a subject and a short message.");
    setBusy(true);
    const { error: err } = await supabase.from("feedback").insert({ member_id: access!.member_id, subject: subject.trim(), message: message.trim() });
    setBusy(false);
    if (err) return toast("error", errorMessage(new Error(err.message)));
    toast("success", "Thank you — your feedback was sent to the officers.");
    setSubject(""); setMessage(""); reload();
  };

  return (
    <>
      <PageHeader title="Feedback & suggestions" description="Share ideas or concerns with the officers." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Subject" htmlFor="fb-s" required><input id="fb-s" className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={160} /></Field>
            <Field label="Message" htmlFor="fb-m" required><textarea id="fb-m" rows={5} className={inputCls} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} /></Field>
            <Button type="submit" loading={busy}>Send feedback</Button>
          </form>
        </Card>
        <div>
          <h2 className="mb-3 font-display text-lg font-bold text-stone-900">My submissions</h2>
          <QueryState loading={loading} error={error} onRetry={reload}>
            {data?.length ? <ul className="space-y-2">{data.map((f) => <li key={f.id} className={cn("rounded-xl border border-stone-200 bg-white p-3")}><div className="flex items-center justify-between gap-2"><p className="min-w-0 truncate font-medium text-stone-900">{f.subject}</p><StatusBadge status={f.status} /></div><p className="text-xs text-stone-500">{fmtDate(f.created_at)}</p></li>)}</ul> : <Alert tone="info">You haven't sent any feedback yet.</Alert>}
          </QueryState>
        </div>
      </div>
    </>
  );
}
