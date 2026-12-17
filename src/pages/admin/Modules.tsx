import { useState } from "react";
import { ResourceManager, type FieldDef, type Option } from "@/components/ResourceManager";
import { Button, IconButton, Modal, QueryState, StatusBadge, useToast, type Column } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { errorMessage, supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { fmtDate, fmtDateTime, fmtMoney, label, type Row } from "@/lib/utils";

const opts = (...v: string[]): Option[] => v.map((x) => ({ value: x, label: label(x) }));
const col = (key: string, header: string, render?: (r: Row) => React.ReactNode, extra?: Partial<Column<Row>>): Column<Row> => ({
  key, header, render: render ?? ((r) => r[key] ?? "—"), ...extra,
});
const status = (key = "status", header = "Status") => col(key, header, (r) => <StatusBadge status={r[key]} />);
const published = col("is_published", "Published", (r) => (r.is_published ? <StatusBadge status="active" /> : <StatusBadge status="inactive" />));

const loadProductions = async (): Promise<Option[]> =>
  ((await supabase.from("productions").select("id,title").order("title")).data ?? []).map((r: Row) => ({ value: r.id, label: r.title }));
const loadFilms = async (): Promise<Option[]> =>
  ((await supabase.from("films").select("id,title").order("title")).data ?? []).map((r: Row) => ({ value: r.id, label: r.title }));
const loadMembers = async (): Promise<Option[]> =>
  ((await supabase.from("members").select("id, profiles(full_name)").is("archived_at", null)).data ?? [])
    .map((r: Row) => ({ value: r.id, label: r.profiles?.full_name ?? "Member" }))
    .sort((a: Option, b: Option) => a.label.localeCompare(b.label));

export function TheaterAdmin() {
  return (
    <ResourceManager
      table="productions" module="theater" title="Theater productions" noun="Production" description="Plays and stage productions shown on the public Theater page."
      searchKeys={["title", "director", "genre"]} filters={[{ name: "status", label: "Status", options: opts("in_development", "upcoming", "now_showing", "completed", "cancelled") }]}
      fields={[
        { name: "title", label: "Title", type: "text", required: true, full: true },
        { name: "status", label: "Status", type: "select", required: true, options: opts("in_development", "upcoming", "now_showing", "completed", "cancelled"), default: "upcoming" },
        { name: "genre", label: "Genre", type: "text" },
        { name: "director", label: "Director", type: "text" },
        { name: "venue", label: "Venue", type: "text" },
        { name: "opens_at", label: "Opens", type: "datetime" },
        { name: "closes_at", label: "Closes", type: "datetime" },
        { name: "synopsis", label: "Synopsis", type: "textarea" },
        { name: "schedule_notes", label: "Schedule notes", type: "textarea", hint: "Show times, matinee details, etc." },
        { name: "poster_url", label: "Poster", type: "image" },
        { name: "is_published", label: "Publish on the public website", type: "checkbox" },
      ]}
      columns={[col("title", "Title", (r) => r.title, { primary: true }), status(), col("opens_at", "Opens", (r) => fmtDate(r.opens_at)), col("director", "Director"), published]}
    />
  );
}

export function FilmsAdmin() {
  return (
    <ResourceManager
      table="films" module="films" title="Films & screenings" noun="Film" description="Films and screenings shown on the public Film page."
      searchKeys={["title", "director", "genre"]} filters={[{ name: "status", label: "Status", options: opts("upcoming", "screening", "archived") }]}
      fields={[
        { name: "title", label: "Title", type: "text", required: true, full: true },
        { name: "status", label: "Status", type: "select", required: true, options: opts("upcoming", "screening", "archived"), default: "upcoming" },
        { name: "genre", label: "Genre", type: "text" },
        { name: "director", label: "Director", type: "text" },
        { name: "runtime_minutes", label: "Runtime (minutes)", type: "number" },
        { name: "screening_at", label: "Screening date & time", type: "datetime" },
        { name: "venue", label: "Venue", type: "text" },
        { name: "trailer_url", label: "Trailer link", type: "url" },
        { name: "synopsis", label: "Synopsis", type: "textarea" },
        { name: "poster_url", label: "Poster", type: "image" },
        { name: "is_published", label: "Publish on the public website", type: "checkbox" },
      ]}
      columns={[col("title", "Title", (r) => r.title, { primary: true }), status(), col("screening_at", "Screening", (r) => fmtDateTime(r.screening_at)), col("director", "Director"), published]}
    />
  );
}

function AttendanceModal({ event, onClose }: { event: Row; onClose: () => void }) {
  const toast = useToast();
  const [saving, setSaving] = useState<string | null>(null);
  const { data, loading, error, reload } = useAsync(async () => {
    const [members, att] = await Promise.all([
      supabase.from("members").select("id, profiles(full_name)").eq("membership_status", "active").is("archived_at", null),
      supabase.from("attendance").select("member_id,status").eq("event_id", event.id),
    ]);
    if (members.error) throw new Error(members.error.message);
    const map = new Map<string, string>((att.data ?? []).map((a: Row) => [a.member_id, a.status]));
    return ((members.data ?? []) as Row[]).map((m) => ({ id: m.id, name: m.profiles?.full_name ?? "Member", status: map.get(m.id) ?? "" })).sort((a, b) => a.name.localeCompare(b.name));
  }, [event.id]);

  const mark = async (memberId: string, st: string) => {
    setSaving(memberId);
    const { error: err } = st
      ? await supabase.from("attendance").upsert({ event_id: event.id, member_id: memberId, status: st }, { onConflict: "event_id,member_id" })
      : await supabase.from("attendance").delete().eq("event_id", event.id).eq("member_id", memberId);
    setSaving(null);
    if (err) return toast("error", errorMessage(new Error(err.message)));
    reload();
  };

  return (
    <Modal open onClose={onClose} title={`Attendance — ${event.title}`} size="lg" footer={<Button onClick={onClose}>Done</Button>}>
      <QueryState loading={loading} error={error} onRetry={reload}>
        {data && data.length === 0 && <p className="text-sm text-stone-600">There are no active members to record.</p>}
        <ul className="divide-y divide-stone-100">
          {data?.map((m) => (
            <li key={m.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium text-stone-800">{m.name}</span>
              <div className="flex gap-1.5" role="group" aria-label={`Attendance for ${m.name}`}>
                {["present", "excused", "absent"].map((s) => (
                  <button key={s} disabled={saving === m.id} onClick={() => mark(m.id, m.status === s ? "" : s)} aria-pressed={m.status === s}
                    className={`min-h-10 flex-1 rounded-lg px-3 text-xs font-semibold sm:flex-none ${m.status === s ? (s === "present" ? "bg-emerald-600 text-white" : s === "absent" ? "bg-red-600 text-white" : "bg-sky-600 text-white") : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}>
                    {label(s)}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </QueryState>
    </Modal>
  );
}

export function EventsAdmin() {
  const { can } = useAuth();
  const [att, setAtt] = useState<Row | null>(null);
  return (
    <>
      <ResourceManager
        table="events" module="events" title="Events & schedules" noun="Event" description="Public events plus member-only rehearsals, auditions, workshops, volunteer duties and meetings."
        orderBy={{ column: "starts_at", ascending: false }} searchKeys={["title", "venue", "event_type"]}
        filters={[{ name: "event_type", label: "Type", options: opts("event", "performance", "screening", "rehearsal", "audition", "workshop", "volunteer", "meeting") }, { name: "visibility", label: "Audience", options: opts("public", "members") }]}
        fields={[
          { name: "title", label: "Title", type: "text", required: true, full: true },
          { name: "event_type", label: "Type", type: "select", required: true, options: opts("event", "performance", "screening", "rehearsal", "audition", "workshop", "volunteer", "meeting"), default: "event" },
          { name: "visibility", label: "Audience", type: "select", required: true, options: [{ value: "public", label: "Public" }, { value: "members", label: "Members only" }], default: "public", hint: "Rehearsals, auditions and meetings should be members-only." },
          { name: "starts_at", label: "Starts", type: "datetime", required: true },
          { name: "ends_at", label: "Ends", type: "datetime" },
          { name: "venue", label: "Venue", type: "text" },
          { name: "production_id", label: "Related production", type: "select", loadOptions: loadProductions },
          { name: "description", label: "Description", type: "textarea" },
          { name: "is_published", label: "Published (visible to its audience)", type: "checkbox" },
        ]}
        columns={[col("title", "Event", (r) => r.title, { primary: true }), col("event_type", "Type", (r) => label(r.event_type)), col("starts_at", "Starts", (r) => fmtDateTime(r.starts_at)), col("visibility", "Audience", (r) => label(r.visibility)), published]}
        rowActions={(r) => (can("events.manage") ? <IconButton icon="check" label="Record attendance" onClick={() => setAtt(r)} /> : null)}
      />
      {att && <AttendanceModal event={att} onClose={() => setAtt(null)} />}
    </>
  );
}

export function AssignmentsAdmin() {
  return (
    <ResourceManager
      table="assignments" module="events" title="Member assignments" noun="Assignment" description="Assign production roles, volunteer duties and tasks. Members are notified and see them in their portal."
      select="*, members(id, profiles(full_name)), productions(title)" orderBy={{ column: "created_at" }} searchKeys={["title", "kind", "status"]}
      filters={[{ name: "kind", label: "Kind", options: opts("production_role", "volunteer", "task") }, { name: "status", label: "Status", options: opts("pending", "in_progress", "done") }]}
      fields={[
        { name: "member_id", label: "Member", type: "select", required: true, loadOptions: loadMembers, lockOnEdit: true, full: true },
        { name: "kind", label: "Kind", type: "select", required: true, options: opts("production_role", "volunteer", "task"), default: "production_role" },
        { name: "title", label: "Role / duty", type: "text", required: true, hint: "e.g. Stage Manager, Lead Role, Ticket Booth" },
        { name: "production_id", label: "Production", type: "select", loadOptions: loadProductions },
        { name: "due_date", label: "Due date", type: "date" },
        { name: "status", label: "Status", type: "select", required: true, options: opts("pending", "in_progress", "done"), default: "pending" },
        { name: "description", label: "Details", type: "textarea" },
      ]}
      columns={[col("title", "Assignment", (r) => r.title, { primary: true }), col("member", "Member", (r) => r.members?.profiles?.full_name ?? "—"), col("kind", "Kind", (r) => label(r.kind)), col("production", "Production", (r) => r.productions?.title ?? "—"), col("due_date", "Due", (r) => fmtDate(r.due_date)), status()]}
    />
  );
}

export function TicketsAdmin() {
  return (
    <ResourceManager
      table="ticket_types" module="tickets" title="Ticket information" noun="Ticket type" description="Prices and how to purchase. Shown on the public Tickets, Theater and Film pages."
      select="*, productions(title), films(title)" searchKeys={["name"]}
      fields={[
        { name: "name", label: "Ticket name", type: "text", required: true, full: true, hint: "e.g. General Admission, Student" },
        { name: "production_id", label: "Production", type: "select", loadOptions: loadProductions, hint: "Choose a production OR a film." },
        { name: "film_id", label: "Film", type: "select", loadOptions: loadFilms },
        { name: "price", label: "Price (PHP)", type: "number", step: "0.01", required: true, default: 0 },
        { name: "quantity", label: "Quantity available", type: "number", hint: "Leave blank if unlimited." },
        { name: "sales_start", label: "Sales start", type: "datetime" },
        { name: "sales_end", label: "Sales end", type: "datetime" },
        { name: "purchase_info", label: "How to purchase", type: "textarea" },
        { name: "is_published", label: "Publish on the public website", type: "checkbox" },
      ]}
      columns={[col("name", "Ticket", (r) => r.name, { primary: true }), col("for", "For", (r) => r.productions?.title ?? r.films?.title ?? "General"), col("price", "Price", (r) => fmtMoney(r.price)), col("quantity", "Qty", (r) => r.quantity ?? "∞"), published]}
    />
  );
}

export function FinanceAdmin() {
  return (
    <ResourceManager
      table="finance_records" module="finance" title="Finance records" noun="Record" description="Income and expenses for the organization. Visible only to authorized officers."
      orderBy={{ column: "record_date" }} searchKeys={["category", "description"]} filters={[{ name: "record_type", label: "Type", options: opts("income", "expense") }]}
      fields={[
        { name: "record_type", label: "Type", type: "select", required: true, options: opts("income", "expense"), default: "income" },
        { name: "amount", label: "Amount (PHP)", type: "number", step: "0.01", required: true },
        { name: "category", label: "Category", type: "text", hint: "e.g. Ticket sales, Costumes, Venue" },
        { name: "record_date", label: "Date", type: "date", required: true, default: new Date().toISOString().slice(0, 10) },
        { name: "description", label: "Description", type: "textarea" },
      ]}
      columns={[col("record_date", "Date", (r) => fmtDate(r.record_date), { primary: true }), status("record_type", "Type"), col("amount", "Amount", (r) => fmtMoney(r.amount)), col("category", "Category"), col("description", "Description", (r) => <span className="line-clamp-2">{r.description ?? "—"}</span>, { hideOnMobile: true })]}
    />
  );
}

export function GalleryAdmin() {
  return (
    <ResourceManager
      table="gallery_items" module="gallery" title="Gallery" noun="Photo" description="Upload photos for the public gallery or the members-only gallery."
      searchKeys={["title", "album", "caption"]} filters={[{ name: "visibility", label: "Audience", options: opts("public", "members") }]}
      fields={[
        { name: "title", label: "Title", type: "text", required: true },
        { name: "album", label: "Album", type: "text", hint: "Photos with the same album name are grouped." },
        { name: "image_url", label: "Image", type: "image", required: true },
        { name: "caption", label: "Caption", type: "textarea" },
        { name: "visibility", label: "Audience", type: "select", required: true, options: [{ value: "public", label: "Public" }, { value: "members", label: "Members only" }], default: "public" },
        { name: "is_published", label: "Published", type: "checkbox" },
      ]}
      columns={[col("image", "Photo", (r) => <img src={r.image_url} alt="" className="h-12 w-12 rounded object-cover" />, { hideOnMobile: true }), col("title", "Title", (r) => r.title, { primary: true }), col("album", "Album"), col("visibility", "Audience", (r) => label(r.visibility)), published]}
    />
  );
}

const CONTENT_KEYS = [
  { value: "hero_tagline", label: "Home hero heading & tagline" },
  { value: "about", label: "About us" },
  { value: "mission", label: "Mission" },
  { value: "vision", label: "Vision" },
  { value: "join_requirements", label: "Join Us — requirements" },
  { value: "join_benefits", label: "Join Us — benefits" },
  { value: "contact_info", label: "Contact information (footer & Contact page)" },
];

export function ContentAdmin() {
  return (
    <>
      <ResourceManager
        table="site_content" module="content" title="Site content" noun="Content block" description="Editable text blocks used across the public website."
        orderBy={{ column: "key", ascending: true }} searchKeys={["key", "title", "body"]}
        fields={[
          { name: "key", label: "Where it appears", type: "select", required: true, options: CONTENT_KEYS, lockOnEdit: true, full: true },
          { name: "title", label: "Heading", type: "text" },
          { name: "body", label: "Text", type: "textarea" },
          { name: "is_published", label: "Published", type: "checkbox", default: true },
        ]}
        columns={[col("key", "Block", (r) => CONTENT_KEYS.find((k) => k.value === r.key)?.label ?? r.key, { primary: true }), col("title", "Heading"), published]}
      />
      <ResourceManager
        embedded
        table="resources" module="content" title="Member resources & documents" noun="Resource" description="Links to documents, meeting minutes and archives shown in the Member Portal."
        searchKeys={["title", "category"]} filters={[{ name: "category", label: "Category", options: opts("resource", "document", "minutes", "archive") }]}
        fields={[
          { name: "title", label: "Title", type: "text", required: true, full: true },
          { name: "category", label: "Category", type: "select", required: true, options: opts("resource", "document", "minutes", "archive"), default: "resource" },
          { name: "url", label: "Link to the file", type: "url", required: true, hint: "Share link (e.g. Google Drive) — make sure access is limited as needed." },
          { name: "description", label: "Description", type: "textarea" },
          { name: "is_published", label: "Visible to members", type: "checkbox" },
        ]}
        columns={[col("title", "Title", (r) => r.title, { primary: true }), col("category", "Category", (r) => label(r.category)), published]}
      />
    </>
  );
}

export function AnnouncementsAdmin() {
  return (
    <ResourceManager
      table="announcements" module="announcements" title="Announcements" noun="Announcement" description="Publishing a members-or-public announcement notifies active members in the portal."
      orderBy={{ column: "published_at" }} searchKeys={["title", "body"]} filters={[{ name: "audience", label: "Audience", options: opts("public", "members") }]}
      fields={[
        { name: "title", label: "Title", type: "text", required: true, full: true },
        { name: "body", label: "Message", type: "textarea", required: true },
        { name: "audience", label: "Audience", type: "select", required: true, options: [{ value: "public", label: "Public (everyone)" }, { value: "members", label: "Members only" }], default: "public" },
        { name: "published_at", label: "Publish at", type: "datetime", hint: "Leave as is to publish immediately.", default: new Date().toISOString() },
        { name: "is_pinned", label: "Pin to top", type: "checkbox" },
        { name: "is_published", label: "Published", type: "checkbox" },
      ]}
      columns={[col("title", "Title", (r) => r.title, { primary: true }), col("audience", "Audience", (r) => label(r.audience)), col("published_at", "Date", (r) => fmtDate(r.published_at)), published]}
    />
  );
}

export function OrganizationAdmin() {
  const officerFields: FieldDef[] = [
    { name: "name", label: "Name", type: "text", required: true },
    { name: "position", label: "Position", type: "text", required: true },
    { name: "photo_url", label: "Photo", type: "image" },
    { name: "bio", label: "Short bio", type: "textarea" },
    { name: "sort_order", label: "Display order", type: "number", default: 0, hint: "Lower numbers appear first." },
    { name: "is_published", label: "Show on the public About page", type: "checkbox" },
  ];
  return (
    <>
      <ResourceManager
        table="org_officers" module="organization" title="Officers" noun="Officer" description="Organization leadership listed on the public About page."
        orderBy={{ column: "sort_order", ascending: true }} searchKeys={["name", "position"]} fields={officerFields}
        columns={[col("name", "Name", (r) => r.name, { primary: true }), col("position", "Position"), col("sort_order", "Order"), published]}
      />
      <ResourceManager
        embedded table="committees" module="organization" title="Committees" noun="Committee" description="Used when creating member accounts and in the Join Us form."
        orderBy={{ column: "name", ascending: true }} searchKeys={["name"]}
        fields={[{ name: "name", label: "Committee name", type: "text", required: true, full: true }, { name: "description", label: "Description", type: "textarea" }]}
        columns={[col("name", "Committee", (r) => r.name, { primary: true }), col("description", "Description")]}
      />
    </>
  );
}

export function TimelineAdmin() {
  return (
    <ResourceManager
      table="timeline_items" module="timeline" title="Organization timeline" noun="Milestone" description="History milestones shown on the public About page."
      orderBy={{ column: "sort_order", ascending: true }} searchKeys={["title", "year"]}
      fields={[
        { name: "year", label: "Year / date", type: "text", required: true },
        { name: "title", label: "Milestone", type: "text", required: true },
        { name: "description", label: "Details", type: "textarea" },
        { name: "sort_order", label: "Display order", type: "number", default: 0, hint: "Lower numbers appear first." },
        { name: "is_published", label: "Published", type: "checkbox" },
      ]}
      columns={[col("year", "Year", (r) => r.year, { primary: true }), col("title", "Milestone"), col("sort_order", "Order"), published]}
    />
  );
}

export function InquiriesAdmin() {
  return (
    <>
      <ResourceManager
        table="inquiries" module="inquiries" title="Public inquiries" noun="Inquiry" allowCreate={false}
        description="Messages sent through the public Contact form." searchKeys={["name", "email", "subject", "message"]}
        filters={[{ name: "status", label: "Status", options: opts("new", "read", "resolved") }]}
        fields={[
          { name: "name", label: "From", type: "text", readOnly: true }, { name: "email", label: "Email", type: "text", readOnly: true },
          { name: "subject", label: "Subject", type: "text", readOnly: true, full: true }, { name: "message", label: "Message", type: "textarea", readOnly: true },
          { name: "status", label: "Status", type: "select", required: true, options: opts("new", "read", "resolved") },
        ]}
        columns={[col("subject", "Subject", (r) => r.subject, { primary: true }), col("name", "From"), col("email", "Email", (r) => <a className="text-crimson-600 underline" href={`mailto:${r.email}`}>{r.email}</a>), col("created_at", "Received", (r) => fmtDate(r.created_at)), status()]}
      />
      <ResourceManager
        embedded table="feedback" module="inquiries" title="Member feedback" noun="Feedback" allowCreate={false}
        description="Suggestions submitted from the Member Portal." select="*, members(profiles(full_name))" searchKeys={["subject", "message"]}
        fields={[
          { name: "subject", label: "Subject", type: "text", readOnly: true, full: true }, { name: "message", label: "Message", type: "textarea", readOnly: true },
          { name: "status", label: "Status", type: "select", required: true, options: opts("new", "reviewed", "resolved") },
        ]}
        columns={[col("subject", "Subject", (r) => r.subject, { primary: true }), col("member", "Member", (r) => r.members?.profiles?.full_name ?? "—"), col("created_at", "Received", (r) => fmtDate(r.created_at)), status()]}
      />
    </>
  );
}
