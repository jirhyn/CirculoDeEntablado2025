import { useMemo, useState } from "react";
import { Alert, Badge, Button, ConfirmDialog, EmptyState, Field, inputCls, PageHeader, QueryState, SearchInput, useToast } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { errorMessage, supabase, unwrap } from "@/lib/supabase";
import { useAsync } from "@/lib/useAsync";
import { cn, label, type Row } from "@/lib/utils";

/** /admin/roles — assign administrator roles to existing accounts */
export function RolesAdmin() {
  const { can, session } = useAuth();
  const toast = useToast();
  const canManage = can("roles.manage");
  const [userId, setUserId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [remove, setRemove] = useState<{ user: Row; role: Row } | null>(null);

  const { data, loading, error, reload } = useAsync(async () => {
    const [roles, assignments, profiles, perms] = await Promise.all([
      unwrap(supabase.from("roles").select("*").order("name")),
      unwrap(supabase.from("user_roles").select("user_id, role_id, roles(id,key,name,is_admin), profiles(id,full_name,email,account_status)")),
      unwrap(supabase.from("profiles").select("id,full_name,email,account_status").order("full_name")),
      unwrap(supabase.from("role_permissions").select("role_id")),
    ]);
    return { roles: roles as Row[], assignments: assignments as Row[], profiles: profiles as Row[], perms: perms as Row[] };
  }, []);

  const admins = useMemo(() => {
    const m = new Map<string, { profile: Row; roles: Row[] }>();
    (data?.assignments ?? []).filter((a) => a.roles?.is_admin && a.profiles).forEach((a) => {
      const e: { profile: Row; roles: Row[] } = m.get(a.user_id) ?? { profile: a.profiles, roles: [] as Row[] };
      e.roles.push(a.roles);
      m.set(a.user_id, e);
    });
    const s = search.trim().toLowerCase();
    return [...m.values()].filter((e) => !s || `${e.profile.full_name} ${e.profile.email}`.toLowerCase().includes(s));
  }, [data, search]);

  const assign = async () => {
    if (!userId || !roleId) return toast("error", "Choose an account and a role.");
    setBusy(true);
    const { error: err } = await supabase.from("user_roles").insert({ user_id: userId, role_id: roleId });
    setBusy(false);
    if (err) return toast("error", /duplicate/i.test(err.message) ? "That account already has this role." : errorMessage(new Error(err.message)));
    toast("success", "Role assigned.");
    setUserId(""); setRoleId("");
    reload();
  };

  const doRemove = async () => {
    if (!remove) return;
    setBusy(true);
    const { error: err } = await supabase.from("user_roles").delete().eq("user_id", remove.user.id).eq("role_id", remove.role.id);
    setBusy(false);
    setRemove(null);
    if (err) return toast("error", errorMessage(new Error(err.message)));
    toast("success", "Role removed.");
    reload();
  };

  const adminRoles = (data?.roles ?? []).filter((r) => r.is_admin);

  return (
    <>
      <PageHeader title="Administrator Roles" description="Assign administrator roles to existing accounts. Each role grants only its own permissions. You cannot change your own roles." />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {canManage && (
          <div className="mb-6 grid gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label="Account" htmlFor="ra-user">
              <select id="ra-user" className={inputCls} value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">Select an account…</option>
                {data?.profiles.filter((p) => p.account_status === "active" && p.id !== session?.user.id).map((p) => <option key={p.id} value={p.id}>{p.full_name} — {p.email}</option>)}
              </select>
            </Field>
            <Field label="Administrator role" htmlFor="ra-role">
              <select id="ra-role" className={inputCls} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                <option value="">Select a role…</option>
                {adminRoles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </Field>
            <Button loading={busy} onClick={assign} icon="plus">Assign role</Button>
          </div>
        )}

        <h2 className="mb-2 font-display text-xl font-bold text-stone-900">Administrators</h2>
        <div className="mb-3 flex"><SearchInput value={search} onChange={setSearch} placeholder="Search administrators…" /></div>
        {admins.length ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {admins.map((a) => (
              <li key={a.profile.id} className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
                <p className="font-semibold text-stone-900">{a.profile.full_name}</p>
                <p className="break-all text-xs text-stone-500">{a.profile.email}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {a.roles.map((r) => (
                    <span key={r.id} className="inline-flex items-center gap-1 rounded-full bg-gold-200 py-0.5 pl-3 pr-1 text-xs font-semibold text-gold-600">
                      {r.name}
                      {canManage && <button aria-label={`Remove ${r.name} from ${a.profile.full_name}`} onClick={() => setRemove({ user: a.profile, role: r })} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-gold-300">×</button>}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon="shield" title="No administrators found" />}

        <h2 className="mb-2 mt-8 font-display text-xl font-bold text-stone-900">Available roles</h2>
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(data?.roles ?? []).map((r) => (
            <li key={r.id} className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2"><p className="font-semibold text-stone-900">{r.name}</p><Badge tone={r.is_admin ? "gold" : "gray"}>{r.is_admin ? "Admin" : "Member"}</Badge></div>
              <p className="mt-1 text-sm text-stone-600">{r.description}</p>
              {r.is_admin && <p className="mt-2 text-xs text-stone-500">{data?.perms.filter((p) => p.role_id === r.id).length} permissions</p>}
            </li>
          ))}
        </ul>
      </QueryState>
      <ConfirmDialog open={!!remove} danger title="Remove role?" loading={busy} confirmLabel="Remove" onClose={() => setRemove(null)} onConfirm={doRemove}
        message={remove && <>Remove <strong>{remove.role.name}</strong> from <strong>{remove.user.full_name}</strong>? They lose these permissions immediately.</>} />
    </>
  );
}

/** /admin/permissions — Super Administrator maps permissions to roles */
export function PermissionsAdmin() {
  const { can } = useAuth();
  const toast = useToast();
  const canManage = can("permissions.manage");
  const [roleKey, setRoleKey] = useState<string>("");
  const [pending, setPending] = useState<string | null>(null);

  const { data, loading, error, reload } = useAsync(async () => {
    const [roles, perms, grants] = await Promise.all([
      unwrap(supabase.from("roles").select("*").eq("is_admin", true).order("name")),
      unwrap(supabase.from("permissions").select("*").order("module").order("action")),
      unwrap(supabase.from("role_permissions").select("role_id,permission_id")),
    ]);
    return { roles: roles as Row[], perms: perms as Row[], grants: grants as Row[] };
  }, []);

  const role = data?.roles.find((r) => r.key === roleKey) ?? data?.roles[0];
  const granted = useMemo(() => new Set((data?.grants ?? []).filter((g) => g.role_id === role?.id).map((g) => g.permission_id)), [data, role]);
  const modules = useMemo(() => {
    const m = new Map<string, Row[]>();
    (data?.perms ?? []).forEach((p) => m.set(p.module, [...(m.get(p.module) ?? []), p]));
    return [...m.entries()];
  }, [data]);

  const toggle = async (perm: Row) => {
    if (!role) return;
    setPending(perm.id);
    const has = granted.has(perm.id);
    const { error: err } = has
      ? await supabase.from("role_permissions").delete().eq("role_id", role.id).eq("permission_id", perm.id)
      : await supabase.from("role_permissions").insert({ role_id: role.id, permission_id: perm.id });
    setPending(null);
    if (err) return toast("error", errorMessage(new Error(err.message)));
    reload();
  };

  const locked = !canManage || role?.key === "super_admin";

  return (
    <>
      <PageHeader title="Permissions" description="Choose what each administrator role may view or manage. Enforced by database Row Level Security, not just the interface." />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {!canManage && <Alert tone="info" className="mb-4">Only a Super Administrator can change permissions. You can review them here.</Alert>}
        <div className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Roles">
          {data?.roles.map((r) => (
            <button key={r.id} role="tab" aria-selected={role?.id === r.id} onClick={() => setRoleKey(r.key)}
              className={cn("min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold", role?.id === r.id ? "bg-ink-900 text-white" : "bg-stone-200 text-stone-700 hover:bg-stone-300")}>{r.name}</button>
          ))}
        </div>
        {role && (
          <>
            <p className="mb-3 text-sm text-stone-600">{role.description}{role.key === "super_admin" && " — Super Administrator permissions are fixed and cannot be removed."}</p>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {modules.map(([mod, list]) => (
                <li key={mod} className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
                  <p className="mb-2 font-semibold text-stone-900">{label(mod)}</p>
                  <div className="space-y-1">
                    {list.map((p) => (
                      <label key={p.id} className={cn("flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 text-sm", locked ? "text-stone-500" : "cursor-pointer hover:bg-stone-50")}>
                        <span>{label(p.action)}</span>
                        <input type="checkbox" className="h-5 w-5 accent-crimson-600" checked={granted.has(p.id)} disabled={locked || pending === p.id} onChange={() => toggle(p)} />
                      </label>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </QueryState>
    </>
  );
}
