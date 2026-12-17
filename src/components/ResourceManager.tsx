import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { errorMessage, supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { fromLocalInput, safeUrl, toLocalInput, type Row } from "@/lib/utils";
import {
  Alert, Button, ConfirmDialog, EmptyState, Field, IconButton, inputCls, Modal, PageHeader, QueryState,
  ResponsiveTable, SearchInput, useToast, type Column,
} from "./ui";
import { Icon } from "./Icon";

export interface Option { value: string; label: string }
export interface FieldDef {
  name: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "datetime" | "select" | "checkbox" | "image" | "url" | "email";
  required?: boolean;
  options?: Option[];
  loadOptions?: () => Promise<Option[]>;
  hint?: string;
  full?: boolean;
  default?: unknown;
  step?: string;
  /** Not editable once a record exists (e.g. identifying relations) */
  lockOnEdit?: boolean;
  /** Shown but never written (e.g. text submitted by the public) */
  readOnly?: boolean;
}

export interface ResourceConfig {
  table: string;
  /** Permission module — `<module>.view` to see, `<module>.manage` to change */
  module: string;
  title: string;
  noun: string;
  description?: string;
  select?: string;
  fields: FieldDef[];
  columns: Column<Row>[];
  orderBy?: { column: string; ascending?: boolean };
  searchKeys?: string[];
  filters?: { name: string; label: string; options: Option[] }[];
  allowCreate?: boolean;
  allowDelete?: boolean;
  embedded?: boolean;
  rowActions?: (row: Row, reload: () => void) => ReactNode;
  emptyText?: string;
}

function ImageField({ value, onChange, table }: { value: string; onChange: (v: string) => void; table: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const upload = async (file?: File) => {
    if (!file) return;
    setErr(null);
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return setErr("Choose a JPG, PNG, WebP or GIF image.");
    if (file.size > 5 * 1024 * 1024) return setErr("Image must be 5 MB or smaller.");
    setBusy(true);
    const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${table}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("media").upload(path, file, { contentType: file.type, upsert: false });
    setBusy(false);
    if (error) return setErr(errorMessage(new Error(error.message)));
    onChange(supabase.storage.from("media").getPublicUrl(path).data.publicUrl);
  };
  return (
    <div className="space-y-2">
      {safeUrl(value) && (
        <div className="flex items-center gap-3">
          <img src={safeUrl(value)} alt="Preview" className="h-20 w-20 rounded-lg border border-stone-200 object-cover" />
          <Button size="sm" variant="secondary" onClick={() => onChange("")}>Remove</Button>
        </div>
      )}
      <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
        <Icon name="upload" className="h-4 w-4" /> {busy ? "Uploading…" : "Upload image"}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={busy} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {err && <p role="alert" className="text-xs font-medium text-red-600">{err}</p>}
    </div>
  );
}

function initialValues(fields: FieldDef[], row?: Row | null): Row {
  const v: Row = {};
  fields.forEach((f) => {
    const raw = row ? row[f.name] : f.default;
    if (f.type === "checkbox") v[f.name] = Boolean(raw ?? false);
    else if (f.type === "datetime") v[f.name] = toLocalInput(raw as string);
    else v[f.name] = raw == null ? "" : String(raw);
  });
  return v;
}

export function ResourceManager(cfg: ResourceConfig) {
  const { can } = useAuth();
  const toast = useToast();
  const canManage = can(`${cfg.module}.manage`);
  const canCreate = canManage && cfg.allowCreate !== false;
  const canDelete = canManage && cfg.allowDelete !== false;

  const [search, setSearch] = useState("");
  const [filterVals, setFilterVals] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, reload } = useAsync(async () => {
    let q = supabase.from(cfg.table).select(cfg.select ?? "*");
    if (cfg.orderBy) q = q.order(cfg.orderBy.column, { ascending: cfg.orderBy.ascending ?? false });
    else q = q.order("created_at", { ascending: false });
    const { data, error } = await q.limit(1000);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as Row[];
  }, [cfg.table]);

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (data ?? []).filter((r) => {
      if (s && !(cfg.searchKeys ?? []).some((k) => String(r[k] ?? "").toLowerCase().includes(s))) return false;
      return Object.entries(filterVals).every(([k, v]) => !v || String(r[k]) === v);
    });
  }, [data, search, filterVals, cfg.searchKeys]);

  const columns = cfg.columns;

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    const { error: err } = await supabase.from(cfg.table).delete().eq("id", deleting.id);
    setBusy(false);
    if (err) return toast("error", errorMessage(new Error(err.message)));
    toast("success", `${cfg.noun} deleted.`);
    setDeleting(null);
    reload();
  };

  const header = cfg.embedded ? (
    <div className="mb-3 mt-2 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="font-display text-xl font-bold text-stone-900">{cfg.title}</h2>
        {cfg.description && <p className="text-sm text-stone-600">{cfg.description}</p>}
      </div>
      {canCreate && <Button icon="plus" onClick={() => setEditing("new")}>Add {cfg.noun.toLowerCase()}</Button>}
    </div>
  ) : (
    <PageHeader title={cfg.title} description={cfg.description} actions={canCreate && <Button icon="plus" onClick={() => setEditing("new")}>Add {cfg.noun.toLowerCase()}</Button>} />
  );

  return (
    <section className={cfg.embedded ? "mb-10" : ""}>
      {header}
      {!canManage && <Alert tone="info" className="mb-4">You have view-only access to this module.</Alert>}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <SearchInput value={search} onChange={setSearch} placeholder={`Search ${cfg.title.toLowerCase()}…`} />
        {cfg.filters?.map((f) => (
          <select key={f.name} aria-label={f.label} value={filterVals[f.name] ?? ""} onChange={(e) => setFilterVals((s) => ({ ...s, [f.name]: e.target.value }))} className={inputCls + " sm:w-48"}>
            <option value="">{f.label}: all</option>
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ))}
      </div>
      <QueryState loading={loading} error={error} onRetry={reload}>
        {rows.length === 0 ? (
          <EmptyState icon="list" title={data?.length ? "No matching records" : `No ${cfg.title.toLowerCase()} yet`}>
            {data?.length ? "Try a different search or filter." : cfg.emptyText ?? (canCreate ? `Use “Add ${cfg.noun.toLowerCase()}” to create the first one.` : "Nothing has been added yet.")}
          </EmptyState>
        ) : (
          <ResponsiveTable
            rows={rows}
            columns={columns}
            rowKey={(r) => r.id}
            onRowClick={canManage ? (r) => setEditing(r) : undefined}
            actions={(r) => (
              <div className="flex flex-wrap items-center justify-end gap-1">
                {cfg.rowActions?.(r, reload)}
                {canManage && <IconButton icon="edit" label={`Edit ${cfg.noun}`} onClick={() => setEditing(r)} />}
                {canDelete && <IconButton icon="trash" tone="danger" label={`Delete ${cfg.noun}`} onClick={() => setDeleting(r)} />}
              </div>
            )}
          />
        )}
      </QueryState>

      {editing && <RecordForm cfg={cfg} row={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      <ConfirmDialog open={!!deleting} danger title={`Delete ${cfg.noun.toLowerCase()}?`} message="This cannot be undone. The action is recorded in the audit log." confirmLabel="Delete" loading={busy} onConfirm={confirmDelete} onClose={() => setDeleting(null)} />
    </section>
  );
}

function RecordForm({ cfg, row, onClose, onSaved }: { cfg: ResourceConfig; row: Row | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [vals, setVals] = useState<Row>(() => initialValues(cfg.fields, row));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [dyn, setDyn] = useState<Record<string, Option[]>>({});

  useEffect(() => {
    cfg.fields.filter((f) => f.loadOptions).forEach((f) => {
      f.loadOptions!().then((o) => setDyn((s) => ({ ...s, [f.name]: o }))).catch(() => undefined);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    const er: Record<string, string> = {};
    const payload: Row = {};
    for (const f of cfg.fields) {
      if (f.readOnly) continue;
      if (row && f.lockOnEdit) continue;
      const v = vals[f.name];
      if (f.type === "checkbox") { payload[f.name] = !!v; continue; }
      const s = String(v ?? "").trim();
      if (f.required && !s) { er[f.name] = `${f.label} is required.`; continue; }
      if (!s) { payload[f.name] = null; continue; }
      if (f.type === "number") {
        const n = Number(s);
        if (Number.isNaN(n)) { er[f.name] = "Enter a valid number."; continue; }
        payload[f.name] = n;
      } else if (f.type === "datetime") payload[f.name] = fromLocalInput(s);
      else if (f.type === "url" && !/^https?:\/\//i.test(s)) er[f.name] = "Enter a full link starting with http:// or https://";
      else if (f.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) er[f.name] = "Enter a valid email address.";
      else payload[f.name] = s;
      if (f.type === "url" && !er[f.name]) payload[f.name] = s;
    }
    setErrors(er);
    if (Object.keys(er).length) return;
    setSaving(true);
    const res = row ? await supabase.from(cfg.table).update(payload).eq("id", row.id) : await supabase.from(cfg.table).insert(payload);
    setSaving(false);
    if (res.error) return toast("error", errorMessage(new Error(res.error.message)));
    toast("success", `${cfg.noun} ${row ? "updated" : "created"}.`);
    onSaved();
  };

  const set = (name: string, v: unknown) => setVals((s) => ({ ...s, [name]: v }));
  const editable = true;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={row ? `Edit ${cfg.noun.toLowerCase()}` : `Add ${cfg.noun.toLowerCase()}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button>{editable && <Button loading={saving} onClick={save}>Save</Button>}</>}
    >
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="grid gap-4 sm:grid-cols-2" noValidate>
        {cfg.fields.map((f) => {
          const id = `f-${f.name}`;
          const disabled = f.readOnly || (!!row && f.lockOnEdit);
          const opts = f.options ?? dyn[f.name] ?? [];
          const full = f.full || f.type === "textarea" || f.type === "image" || f.type === "checkbox";
          return (
            <Field key={f.name} label={f.label} htmlFor={id} required={f.required && !disabled} hint={f.hint} error={errors[f.name]} className={full ? "sm:col-span-2" : ""}>
              {f.type === "textarea" ? (
                <textarea id={id} rows={4} className={inputCls} value={vals[f.name]} disabled={disabled} onChange={(e) => set(f.name, e.target.value)} />
              ) : f.type === "select" ? (
                <select id={id} className={inputCls} value={vals[f.name]} disabled={disabled} onChange={(e) => set(f.name, e.target.value)}>
                  <option value="">{f.required ? "Select…" : "— None —"}</option>
                  {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : f.type === "checkbox" ? (
                <label className="flex min-h-11 items-center gap-2 text-sm text-stone-700">
                  <input id={id} type="checkbox" className="h-5 w-5 rounded border-stone-300 accent-crimson-600" checked={!!vals[f.name]} onChange={(e) => set(f.name, e.target.checked)} /> Yes
                </label>
              ) : f.type === "image" ? (
                <ImageField value={vals[f.name]} onChange={(v) => set(f.name, v)} table={cfg.table} />
              ) : (
                <input
                  id={id}
                  className={inputCls}
                  disabled={disabled}
                  type={f.type === "datetime" ? "datetime-local" : f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "email" ? "email" : f.type === "url" ? "url" : "text"}
                  step={f.step}
                  value={vals[f.name]}
                  onChange={(e) => set(f.name, e.target.value)}
                />
              )}
            </Field>
          );
        })}
      </form>
    </Modal>
  );
}
