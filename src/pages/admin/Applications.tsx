import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Button, EmptyState, Field, inputCls, Modal, PageHeader, QueryState, ResponsiveTable, SearchInput, StatusBadge, useToast, type Column } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { errorMessage, supabase, unwrap } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { fmtDate, fmtDateTime, label, type Row } from "@/lib/utils";

function Detail({ app, onClose, onSaved }: { app: Row; onClose: () => void; onSaved: () => void }) {
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const canReview = can("applications.manage");
  const [notes, setNotes] = useState<string>(app.reviewer_notes ?? "");
  const [busy, setBusy] = useState<string | null>(null);

  const decide = async (status: "approved" | "rejected" | "needs_info") => {
    if (status !== "approved" && !notes.trim()) return toast("error", "Add a note for the applicant record before declining or requesting information.");
    setBusy(status);
    const { error } = await supabase.from("membership_applications").update({ status, reviewer_notes: notes.trim() || null }).eq("id", app.id);
    setBusy(null);
    if (error) return toast("error", errorMessage(new Error(error.message)));
    toast("success", status === "approved" ? "Application approved. Create the member account next." : "Application updated.");
    onSaved();
  };

  const rows: [string, string | null][] = [
    ["Email", app.email], ["Contact number", app.contact_number], ["Student number", app.student_number], ["Year level", app.year_level],
    ["College / Department", app.college], ["Course", app.course], ["Preferred committee", app.preferred_committee], ["Submitted", fmtDateTime(app.created_at)],
  ];

  return (
    <Modal open onClose={onClose} size="lg" title={app.full_name} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="mb-3 flex items-center gap-2"><StatusBadge status={app.status} />{app.reviewed_at && <span className="text-xs text-stone-500">Reviewed {fmtDate(app.reviewed_at)}</span>}</div>
      <dl className="grid gap-2 sm:grid-cols-2">
        {rows.map(([k, v]) => <div key={k} className="rounded-lg bg-stone-50 p-3"><dt className="text-xs text-stone-500">{k}</dt><dd className="mt-0.5 break-words text-sm font-medium text-stone-900">{v || "—"}</dd></div>)}
      </dl>
      {app.reason && <div className="mt-3 rounded-lg bg-stone-50 p-3"><p className="text-xs text-stone-500">Reason for joining</p><p className="mt-0.5 whitespace-pre-line break-words text-sm text-stone-900">{app.reason}</p></div>}
      {canReview ? (
        <div className="mt-4 space-y-3">
          <Field label="Reviewer notes" htmlFor="rv-notes" hint="Required when declining or requesting more information."><textarea id="rv-notes" rows={3} className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <div className="grid gap-2 sm:grid-cols-3">
            <Button loading={busy === "approved"} disabled={!!busy} onClick={() => decide("approved")} icon="check">Approve</Button>
            <Button variant="secondary" loading={busy === "needs_info"} disabled={!!busy} onClick={() => decide("needs_info")}>Request info</Button>
            <Button variant="danger" loading={busy === "rejected"} disabled={!!busy} onClick={() => decide("rejected")}>Reject</Button>
          </div>
          <Alert tone="info">Approving an application does <strong>not</strong> create a login. Account creation is a separate step in Member Accounts.</Alert>
          {app.status === "approved" && can("members.manage") && (
            <Button icon="users" className="w-full" onClick={() => navigate("/admin/members", { state: { application: app } })}>Create member account for this applicant</Button>
          )}
        </div>
      ) : (
        app.reviewer_notes && <Alert tone="info" className="mt-3" title="Reviewer notes">{app.reviewer_notes}</Alert>
      )}
    </Modal>
  );
}

export default function ApplicationsAdmin() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const { data, loading, error, reload } = useAsync(() => unwrap(supabase.from("membership_applications").select("*").order("created_at", { ascending: false }).limit(1000)) as Promise<Row[]>, []);

  useEffect(() => {
    const ch = supabase.channel("applications-live").on("postgres_changes", { event: "*", schema: "public", table: "membership_applications" }, () => reload()).subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [reload]);

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (data ?? []).filter((a) => (!status || a.status === status) && (!s || [a.full_name, a.email, a.student_number, a.course].some((v) => String(v ?? "").toLowerCase().includes(s))));
  }, [data, search, status]);
  const sel = data?.find((a) => a.id === selected) ?? null;

  const columns: Column<Row>[] = [
    { key: "n", header: "Applicant", primary: true, render: (a) => <div><p className="font-semibold text-stone-900">{a.full_name}</p><p className="break-all text-xs font-normal text-stone-500">{a.email}</p></div> },
    { key: "c", header: "Course", render: (a) => a.course ?? "—" },
    { key: "pc", header: "Preferred committee", hideOnMobile: true, render: (a) => a.preferred_committee ?? "—" },
    { key: "d", header: "Submitted", render: (a) => fmtDate(a.created_at) },
    { key: "s", header: "Status", render: (a) => <StatusBadge status={a.status} /> },
  ];

  return (
    <>
      <PageHeader title="Membership Applications" description="Applications from the public Join Us form. Reviewing an application never creates an account automatically." />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <SearchInput value={search} onChange={setSearch} placeholder="Search applicants…" />
        <select aria-label="Status" className={inputCls + " sm:w-52"} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Status: all</option>{["pending", "needs_info", "approved", "rejected"].map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length ? <ResponsiveTable rows={rows} columns={columns} rowKey={(a) => a.id} onRowClick={(a) => setSelected(a.id)} actions={(a) => <Button size="sm" variant="secondary" onClick={() => setSelected(a.id)}>Review</Button>} /> : <EmptyState icon="clipboard" title={data?.length ? "No applications match" : "No applications yet"}>{data?.length ? "Adjust your search or filter." : "New submissions from the Join Us page appear here in real time."}</EmptyState>}
      </QueryState>
      {sel && <Detail app={sel} onClose={() => setSelected(null)} onSaved={() => { reload(); }} />}
    </>
  );
}
