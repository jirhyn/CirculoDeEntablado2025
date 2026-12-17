-- =====================================================================
-- Circulo De Entablado — complete Supabase schema, RLS and security
-- Run once in: Supabase Dashboard → SQL Editor (or `supabase db push`)
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z_]+$'),
  name text not null,
  description text,
  is_admin boolean not null default false,
  is_system boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  module text not null,
  action text not null check (action in ('view','manage')),
  description text,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_id, permission_id)
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null check (char_length(full_name) between 2 and 120),
  contact_number text check (contact_number is null or char_length(contact_number) <= 30),
  avatar_url text,
  account_status text not null default 'pending_activation'
    check (account_status in ('active','pending_activation','inactive','suspended','archived')),
  notification_prefs jsonb not null default '{"announcements":true,"events":true,"assignments":true}'::jsonb,
  privacy_prefs jsonb not null default '{"show_in_directory":true,"show_contact":false}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_lower_key on public.profiles (lower(email));
create index profiles_status_idx on public.profiles (account_status);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  assigned_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (user_id, role_id)
);
create index user_roles_role_idx on public.user_roles (role_id);

create table public.committees (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  student_number text,
  college text,
  course text,
  year_level text,
  committee_id uuid references public.committees(id) on delete set null,
  membership_role text not null default 'Member',
  membership_status text not null default 'active'
    check (membership_status in ('active','inactive','lapsed','alumni')),
  member_since date default current_date,
  valid_until date,
  qr_token text not null unique default encode(gen_random_bytes(16), 'hex'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index members_student_number_key on public.members (student_number) where student_number is not null;
create index members_committee_idx on public.members (committee_id);
create index members_status_idx on public.members (membership_status);

create table public.membership_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_number text check (contact_number is null or char_length(contact_number) <= 30),
  student_number text check (student_number is null or char_length(student_number) <= 40),
  college text check (college is null or char_length(college) <= 120),
  course text check (course is null or char_length(course) <= 120),
  year_level text check (year_level is null or char_length(year_level) <= 40),
  preferred_committee text check (preferred_committee is null or char_length(preferred_committee) <= 120),
  reason text check (reason is null or char_length(reason) <= 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected','needs_info')),
  reviewer_notes text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index membership_applications_open_email_key
  on public.membership_applications (lower(email)) where status in ('pending','needs_info');
create index membership_applications_status_idx on public.membership_applications (status, created_at desc);

create table public.membership_history (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  event_type text not null,
  description text not null,
  old_value text,
  new_value text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index membership_history_member_idx on public.membership_history (member_id, created_at desc);

create table public.membership_renewals (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  school_year text not null check (char_length(school_year) between 4 and 20),
  status text not null default 'pending' check (status in ('pending','completed')),
  amount numeric(10,2) not null default 0 check (amount >= 0),
  renewed_on date,
  valid_until date,
  notes text,
  recorded_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index membership_renewals_member_idx on public.membership_renewals (member_id, created_at desc);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- Public / organisational content ---------------------------------------
create table public.productions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  synopsis text,
  genre text,
  director text,
  venue text,
  poster_url text,
  status text not null default 'upcoming'
    check (status in ('in_development','upcoming','now_showing','completed','cancelled')),
  opens_at timestamptz,
  closes_at timestamptz,
  schedule_notes text,
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index productions_pub_idx on public.productions (is_published, opens_at);

create table public.films (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  synopsis text,
  genre text,
  director text,
  runtime_minutes integer check (runtime_minutes is null or runtime_minutes > 0),
  poster_url text,
  trailer_url text,
  venue text,
  screening_at timestamptz,
  status text not null default 'upcoming' check (status in ('upcoming','screening','archived')),
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index films_pub_idx on public.films (is_published, screening_at);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  event_type text not null default 'event'
    check (event_type in ('event','performance','screening','rehearsal','audition','workshop','volunteer','meeting')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  venue text,
  visibility text not null default 'public' check (visibility in ('public','members')),
  production_id uuid references public.productions(id) on delete set null,
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_start_idx on public.events (starts_at);
create index events_type_idx on public.events (event_type, starts_at);

create table public.ticket_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  production_id uuid references public.productions(id) on delete cascade,
  film_id uuid references public.films(id) on delete cascade,
  price numeric(10,2) not null default 0 check (price >= 0),
  quantity integer check (quantity is null or quantity >= 0),
  sales_start timestamptz,
  sales_end timestamptz,
  purchase_info text,
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (production_id is null or film_id is null)
);

create table public.finance_records (
  id uuid primary key default gen_random_uuid(),
  record_type text not null check (record_type in ('income','expense')),
  category text,
  amount numeric(12,2) not null check (amount > 0),
  description text,
  record_date date not null default current_date,
  recorded_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index finance_date_idx on public.finance_records (record_date desc);

create table public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  caption text,
  album text,
  image_url text not null,
  visibility text not null default 'public' check (visibility in ('public','members')),
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.timeline_items (
  id uuid primary key default gen_random_uuid(),
  year text not null,
  title text not null,
  description text,
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.org_officers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  position text not null,
  bio text,
  photo_url text,
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.site_content (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z_]+$'),
  title text,
  body text,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience text not null default 'public' check (audience in ('public','members')),
  is_pinned boolean not null default false,
  is_published boolean not null default false,
  published_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index announcements_pub_idx on public.announcements (is_published, published_at desc);

create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject text not null check (char_length(subject) between 2 and 160),
  message text not null check (char_length(message) between 5 and 4000),
  status text not null default 'new' check (status in ('new','read','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  category text not null default 'resource' check (category in ('resource','document','minutes','archive')),
  url text not null,
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  status text not null check (status in ('present','absent','excused')),
  recorded_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (event_id, member_id)
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null default 'production_role' check (kind in ('production_role','volunteer','task')),
  title text not null,
  description text,
  production_id uuid references public.productions(id) on delete set null,
  event_id uuid references public.events(id) on delete set null,
  due_date date,
  status text not null default 'pending' check (status in ('pending','in_progress','done')),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index assignments_member_idx on public.assignments (member_id, status);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  subject text not null check (char_length(subject) between 2 and 160),
  message text not null check (char_length(message) between 5 and 4000),
  status text not null default 'new' check (status in ('new','reviewed','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 2. SECURITY FUNCTIONS (SECURITY DEFINER — trusted role checks)
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- internal helpers: server-side only
create or replace function public.user_is_active(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = uid and p.account_status = 'active')
$$;

create or replace function public.user_has_permission(uid uuid, perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    join public.roles r on r.id = ur.role_id and r.is_admin
    join public.role_permissions rp on rp.role_id = r.id
    join public.permissions pm on pm.id = rp.permission_id
    where p.id = uid and p.account_status = 'active' and pm.key = perm
  )
$$;

create or replace function public.user_is_super_admin(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    join public.roles r on r.id = ur.role_id
    where p.id = uid and p.account_status = 'active' and r.key = 'super_admin'
  )
$$;

create or replace function public.find_auth_user_id(lookup_email text) returns uuid
language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(lookup_email) limit 1
$$;

create or replace function public.revoke_user_sessions(uid uuid) returns void
language sql security definer set search_path = public, auth as $$
  delete from auth.sessions where user_id = uid
$$;

-- request-scoped helpers (used by RLS and the frontend)
create or replace function public.is_active_account() returns boolean
language sql stable security definer set search_path = public as $$ select public.user_is_active(auth.uid()) $$;

create or replace function public.has_permission(perm text) returns boolean
language sql stable security definer set search_path = public as $$ select public.user_has_permission(auth.uid(), perm) $$;

create or replace function public.is_admin_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    join public.roles r on r.id = ur.role_id and r.is_admin
    where p.id = auth.uid() and p.account_status = 'active'
  )
$$;

create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    join public.members m on m.user_id = p.id
    join public.user_roles ur on ur.user_id = p.id
    join public.roles r on r.id = ur.role_id and r.key = 'member'
    where p.id = auth.uid() and p.account_status = 'active'
      and m.membership_status = 'active' and m.archived_at is null
  )
$$;

-- Single source of truth for login routing: role, status and permissions.
create or replace function public.get_my_access() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  prof public.profiles;
  mem public.members;
  roles_json jsonb;
  perms_json jsonb := '[]'::jsonb;
  admin_flag boolean;
  member_flag boolean;
  deny text;
begin
  if uid is null then
    return jsonb_build_object('allowed', false, 'reason', 'unauthenticated');
  end if;
  select * into prof from public.profiles where id = uid;
  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'no_profile');
  end if;
  select * into mem from public.members where user_id = uid;
  select coalesce(jsonb_agg(jsonb_build_object('key', r.key, 'name', r.name, 'is_admin', r.is_admin)), '[]'::jsonb)
    into roles_json
    from public.user_roles ur join public.roles r on r.id = ur.role_id where ur.user_id = uid;
  admin_flag := prof.account_status = 'active' and exists (
    select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id and r.is_admin where ur.user_id = uid);
  member_flag := prof.account_status = 'active' and mem.id is not null
    and mem.membership_status = 'active' and mem.archived_at is null
    and exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id and r.key = 'member' where ur.user_id = uid);

  if prof.account_status = 'pending_activation' then deny := 'pending_activation';
  elsif prof.account_status <> 'active' then deny := 'disabled';
  elsif not admin_flag and not member_flag then
    deny := case when jsonb_array_length(roles_json) = 0 then 'no_role' else 'membership_inactive' end;
  end if;

  if admin_flag then
    select coalesce(jsonb_agg(distinct pm.key), '[]'::jsonb) into perms_json
      from public.user_roles ur
      join public.roles r on r.id = ur.role_id and r.is_admin
      join public.role_permissions rp on rp.role_id = r.id
      join public.permissions pm on pm.id = rp.permission_id
      where ur.user_id = uid;
  end if;

  return jsonb_build_object(
    'allowed', deny is null, 'reason', deny,
    'account_status', prof.account_status, 'full_name', prof.full_name, 'email', prof.email,
    'avatar_url', prof.avatar_url, 'roles', roles_json, 'permissions', perms_json,
    'is_admin', coalesce(admin_flag, false), 'is_member', coalesce(member_flag, false),
    'member_id', mem.id, 'membership_status', mem.membership_status);
end $$;

-- Called after an invited member sets their own password.
create or replace function public.activate_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  update public.profiles set account_status = 'active'
    where id = auth.uid() and account_status = 'pending_activation';
  if found then
    select id into mid from public.members where user_id = auth.uid();
    if mid is not null then
      insert into public.membership_history (member_id, event_type, description, old_value, new_value, created_by)
      values (mid, 'account', 'Member completed account activation', 'pending_activation', 'active', auth.uid());
    end if;
  end if;
end $$;

-- Members can only change the status of their OWN assignment.
create or replace function public.set_my_assignment_status(aid uuid, new_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if new_status not in ('pending','in_progress','done') then raise exception 'Invalid status'; end if;
  if not public.is_active_member() then raise exception 'Not allowed'; end if;
  update public.assignments a set status = new_status
    where a.id = aid and a.member_id in (select m.id from public.members m where m.user_id = auth.uid());
end $$;

-- Privacy-aware directory for active members.
create or replace function public.member_directory()
returns table (member_id uuid, full_name text, avatar_url text, committee text, course text,
               year_level text, membership_role text, email text, contact_number text)
language sql stable security definer set search_path = public as $$
  select m.id, p.full_name, p.avatar_url, c.name, m.course, m.year_level, m.membership_role,
         case when coalesce((p.privacy_prefs->>'show_contact')::boolean, false) then p.email end,
         case when coalesce((p.privacy_prefs->>'show_contact')::boolean, false) then p.contact_number end
  from public.members m
  join public.profiles p on p.id = m.user_id
  left join public.committees c on c.id = m.committee_id
  where public.is_active_member()
    and p.account_status = 'active' and m.membership_status = 'active' and m.archived_at is null
    and coalesce((p.privacy_prefs->>'show_in_directory')::boolean, true)
  order by p.full_name
$$;

-- One-time bootstrap of the first Super Administrator (run from SQL editor only).
create or replace function public.bootstrap_super_admin(admin_email text) returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid; nm text;
begin
  if exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id where r.key = 'super_admin') then
    raise exception 'A Super Administrator already exists. Use the Admin Portal to manage roles.';
  end if;
  select id, coalesce(raw_user_meta_data->>'full_name', 'Super Administrator') into uid, nm
    from auth.users where lower(email) = lower(admin_email);
  if uid is null then raise exception 'Create this user first in Supabase → Authentication → Users.'; end if;
  insert into public.profiles (id, email, full_name, account_status) values (uid, lower(admin_email), nm, 'active')
    on conflict (id) do update set account_status = 'active';
  insert into public.user_roles (user_id, role_id) select uid, id from public.roles where key = 'super_admin';
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
    values (uid, 'bootstrap', 'user_roles', uid::text, jsonb_build_object('role', 'super_admin'));
  return 'Super Administrator created for ' || admin_email;
end $$;

-- Lock down who may execute what.
revoke execute on function public.user_is_active(uuid), public.user_has_permission(uuid, text),
  public.user_is_super_admin(uuid), public.find_auth_user_id(text), public.revoke_user_sessions(uuid),
  public.bootstrap_super_admin(text) from public, anon, authenticated;
grant execute on function public.user_is_active(uuid), public.user_has_permission(uuid, text),
  public.user_is_super_admin(uuid), public.find_auth_user_id(text), public.revoke_user_sessions(uuid)
  to service_role;
revoke execute on function public.get_my_access(), public.activate_my_account(),
  public.set_my_assignment_status(uuid, text), public.member_directory() from public, anon;
grant execute on function public.get_my_access(), public.activate_my_account(),
  public.set_my_assignment_status(uuid, text), public.member_directory() to authenticated;
grant execute on function public.has_permission(text), public.is_admin_user(),
  public.is_active_member(), public.is_active_account() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. TRIGGERS
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','members','membership_applications','productions','films','events',
    'ticket_types','gallery_items','timeline_items','org_officers','site_content','announcements',
    'inquiries','resources','assignments','feedback'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- Audit trail for direct (RLS-protected) administrative changes
create or replace function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare rec jsonb;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.audit_logs (actor_id, actor_email, action, entity_type, entity_id, details)
  values (auth.uid(), auth.jwt() ->> 'email', lower(tg_op), tg_table_name, rec ->> 'id',
    case when tg_op = 'UPDATE' then jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new)) else rec end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['productions','films','events','ticket_types','finance_records','gallery_items',
    'timeline_items','org_officers','site_content','announcements','resources','assignments','attendance',
    'committees','user_roles','role_permissions','membership_renewals'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row_change()', t || '_audit', t);
  end loop;
end $$;
create trigger membership_applications_audit after update or delete on public.membership_applications
  for each row execute function public.audit_row_change();

create or replace function public.stamp_application_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end $$;
create trigger membership_applications_review before update on public.membership_applications
  for each row execute function public.stamp_application_review();

-- Prevent lock-out: the Super Administrator role keeps all permissions and at least one holder.
create or replace function public.protect_super_admin() returns trigger
language plpgsql security definer set search_path = public as $$
declare rkey text; remaining integer;
begin
  if tg_table_name = 'role_permissions' then
    select key into rkey from public.roles where id = old.role_id;
    if rkey = 'super_admin' and exists (select 1 from public.roles where id = old.role_id) then
      raise exception 'Super Administrator permissions cannot be removed.';
    end if;
  else
    select key into rkey from public.roles where id = old.role_id;
    if rkey = 'super_admin' then
      select count(*) into remaining from public.user_roles ur join public.roles r on r.id = ur.role_id
        where r.key = 'super_admin' and ur.user_id <> old.user_id;
      if remaining = 0 then raise exception 'At least one Super Administrator must remain.'; end if;
    end if;
  end if;
  return old;
end $$;
create trigger role_permissions_protect before delete on public.role_permissions
  for each row execute function public.protect_super_admin();
create trigger user_roles_protect before delete on public.user_roles
  for each row execute function public.protect_super_admin();

-- Renewals keep the member record and history in sync
create or replace function public.apply_renewal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.members set membership_status = 'active',
    valid_until = coalesce(new.valid_until, valid_until) where id = new.member_id;
  insert into public.membership_history (member_id, event_type, description, new_value, created_by)
  values (new.member_id, 'renewal', 'Membership renewed for ' || new.school_year, new.valid_until::text, auth.uid());
  return new;
end $$;
create trigger renewals_apply_ins after insert on public.membership_renewals
  for each row when (new.status = 'completed') execute function public.apply_renewal();
create trigger renewals_apply_upd after update on public.membership_renewals
  for each row when (new.status = 'completed' and old.status is distinct from new.status)
  execute function public.apply_renewal();

-- Notifications for active members
create or replace function public.notify_announcement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_published and (tg_op = 'INSERT' or old.is_published is distinct from true) then
    insert into public.notifications (user_id, title, body, link)
    select p.id, 'New announcement: ' || new.title, left(new.body, 160), '/member/announcements'
    from public.profiles p join public.members m on m.user_id = p.id
    where p.account_status = 'active' and m.membership_status = 'active' and m.archived_at is null
      and coalesce((p.notification_prefs->>'announcements')::boolean, true);
  end if;
  return new;
end $$;
create trigger announcements_notify after insert or update of is_published on public.announcements
  for each row execute function public.notify_announcement();

create or replace function public.notify_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, title, body, link)
  select m.user_id, 'New assignment: ' || new.title, new.description, '/member/roles'
  from public.members m join public.profiles p on p.id = m.user_id
  where m.id = new.member_id and coalesce((p.notification_prefs->>'assignments')::boolean, true);
  return new;
end $$;
create trigger assignments_notify after insert on public.assignments
  for each row execute function public.notify_assignment();

-- ---------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.members enable row level security;
alter table public.membership_applications enable row level security;
alter table public.membership_history enable row level security;
alter table public.membership_renewals enable row level security;
alter table public.audit_logs enable row level security;
alter table public.inquiries enable row level security;
alter table public.attendance enable row level security;
alter table public.assignments enable row level security;
alter table public.feedback enable row level security;
alter table public.notifications enable row level security;

-- roles & permissions
create policy roles_select on public.roles for select to authenticated using (public.is_admin_user());
create policy permissions_select on public.permissions for select to authenticated using (public.is_admin_user());
create policy role_permissions_select on public.role_permissions for select to authenticated using (public.is_admin_user());
create policy role_permissions_insert on public.role_permissions for insert to authenticated
  with check (public.has_permission('permissions.manage'));
create policy role_permissions_delete on public.role_permissions for delete to authenticated
  using (public.has_permission('permissions.manage'));

create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_permission('roles.view') or public.has_permission('members.view'));
create policy user_roles_insert on public.user_roles for insert to authenticated
  with check (public.has_permission('roles.manage') and user_id <> auth.uid());
create policy user_roles_delete on public.user_roles for delete to authenticated
  using (public.has_permission('roles.manage') and user_id <> auth.uid());

-- profiles: users edit ONLY harmless columns of their own row
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_permission('members.view') or public.has_permission('roles.view')
         or public.has_permission('permissions.view'));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid() and public.is_active_account()) with check (id = auth.uid());
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, contact_number, avatar_url, notification_prefs, privacy_prefs) on public.profiles to authenticated;

-- members: read-only from the browser. Writes happen in the Edge Function.
create policy members_select on public.members for select to authenticated
  using ((user_id = auth.uid() and public.is_active_account()) or public.has_permission('members.view'));
revoke insert, update, delete on public.members from anon, authenticated;

create policy history_select on public.membership_history for select to authenticated
  using (public.has_permission('members.view')
         or member_id in (select m.id from public.members m where m.user_id = auth.uid() and public.is_active_account()));
revoke insert, update, delete on public.membership_history from anon, authenticated;

create policy renewals_select on public.membership_renewals for select to authenticated
  using (public.has_permission('members.view')
         or member_id in (select m.id from public.members m where m.user_id = auth.uid() and public.is_active_account()));
create policy renewals_insert on public.membership_renewals for insert to authenticated with check (public.has_permission('members.manage'));
create policy renewals_update on public.membership_renewals for update to authenticated
  using (public.has_permission('members.manage')) with check (public.has_permission('members.manage'));
create policy renewals_delete on public.membership_renewals for delete to authenticated using (public.has_permission('members.manage'));

-- applications: anyone may submit (as pending); only authorised admins read / review
create policy applications_insert on public.membership_applications for insert to anon, authenticated
  with check (status = 'pending' and reviewer_notes is null and reviewed_by is null and reviewed_at is null);
create policy applications_select on public.membership_applications for select to authenticated using (public.has_permission('applications.view'));
create policy applications_update on public.membership_applications for update to authenticated
  using (public.has_permission('applications.manage')) with check (public.has_permission('applications.manage'));
create policy applications_delete on public.membership_applications for delete to authenticated using (public.has_permission('applications.manage'));

create policy audit_select on public.audit_logs for select to authenticated using (public.has_permission('audit.view'));
revoke insert, update, delete on public.audit_logs from anon, authenticated;

create policy inquiries_insert on public.inquiries for insert to anon, authenticated with check (status = 'new');
create policy inquiries_select on public.inquiries for select to authenticated using (public.has_permission('inquiries.view'));
create policy inquiries_update on public.inquiries for update to authenticated
  using (public.has_permission('inquiries.manage')) with check (public.has_permission('inquiries.manage'));
create policy inquiries_delete on public.inquiries for delete to authenticated using (public.has_permission('inquiries.manage'));

create policy attendance_select on public.attendance for select to authenticated
  using (public.has_permission('events.view')
         or member_id in (select m.id from public.members m where m.user_id = auth.uid() and public.is_active_account()));
create policy attendance_insert on public.attendance for insert to authenticated with check (public.has_permission('events.manage'));
create policy attendance_update on public.attendance for update to authenticated
  using (public.has_permission('events.manage')) with check (public.has_permission('events.manage'));
create policy attendance_delete on public.attendance for delete to authenticated using (public.has_permission('events.manage'));

create policy assignments_select on public.assignments for select to authenticated
  using (public.has_permission('events.view')
         or member_id in (select m.id from public.members m where m.user_id = auth.uid() and public.is_active_account()));
create policy assignments_insert on public.assignments for insert to authenticated with check (public.has_permission('events.manage'));
create policy assignments_update on public.assignments for update to authenticated
  using (public.has_permission('events.manage')) with check (public.has_permission('events.manage'));
create policy assignments_delete on public.assignments for delete to authenticated using (public.has_permission('events.manage'));

create policy feedback_insert on public.feedback for insert to authenticated
  with check (public.is_active_member()
              and member_id in (select m.id from public.members m where m.user_id = auth.uid()) and status = 'new');
create policy feedback_select on public.feedback for select to authenticated
  using (public.has_permission('inquiries.view')
         or member_id in (select m.id from public.members m where m.user_id = auth.uid() and public.is_active_account()));
create policy feedback_update on public.feedback for update to authenticated
  using (public.has_permission('inquiries.manage')) with check (public.has_permission('inquiries.manage'));
create policy feedback_delete on public.feedback for delete to authenticated using (public.has_permission('inquiries.manage'));

create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = auth.uid());
revoke insert, update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Published content: public read of published rows, permission-based management
do $$
declare t record;
begin
  for t in select * from (values
    ('productions', 'theater', 'is_published'),
    ('films', 'films', 'is_published'),
    ('events', 'events', 'is_published and (visibility = ''public'' or (visibility = ''members'' and public.is_active_member()))'),
    ('ticket_types', 'tickets', 'is_published'),
    ('gallery_items', 'gallery', 'is_published and (visibility = ''public'' or public.is_active_member())'),
    ('timeline_items', 'timeline', 'is_published'),
    ('org_officers', 'organization', 'is_published'),
    ('committees', 'organization', 'true'),
    ('site_content', 'content', 'is_published'),
    ('announcements', 'announcements', 'is_published and published_at <= now() and (audience = ''public'' or public.is_active_member())'),
    ('resources', 'content', 'is_published and public.is_active_member()'),
    ('finance_records', 'finance', 'false')
  ) as v(tbl, module, pub)
  loop
    execute format('alter table public.%I enable row level security', t.tbl);
    execute format('create policy %I on public.%I for select using ((%s) or public.has_permission(%L))',
      t.tbl || '_select', t.tbl, t.pub, t.module || '.view');
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_permission(%L))',
      t.tbl || '_insert', t.tbl, t.module || '.manage');
    execute format('create policy %I on public.%I for update to authenticated using (public.has_permission(%L)) with check (public.has_permission(%L))',
      t.tbl || '_update', t.tbl, t.module || '.manage', t.module || '.manage');
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_permission(%L))',
      t.tbl || '_delete', t.tbl, t.module || '.manage');
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 5. SEED: system roles, permissions and default grants
-- ---------------------------------------------------------------------
insert into public.roles (key, name, description, is_admin) values
  ('member', 'Member', 'Organization member with Member Portal access', false),
  ('super_admin', 'Super Administrator', 'Full system-wide control, including roles and permissions', true),
  ('president', 'President', 'Organization president', true),
  ('vice_president', 'Vice President', 'Organization vice president', true),
  ('secretary', 'Secretary', 'Records, announcements and applications', true),
  ('treasurer', 'Treasurer', 'Finance and reporting', true),
  ('membership_officer', 'Membership Officer', 'Member accounts, applications and renewals', true),
  ('production_manager', 'Production Manager', 'Theater productions, films and scheduling', true),
  ('ticketing_officer', 'Ticketing Officer', 'Ticket information and sales setup', true),
  ('public_relations_officer', 'Public Relations Officer', 'Public content, announcements and inquiries', true),
  ('media_gallery_manager', 'Media/Gallery Manager', 'Galleries and media', true),
  ('committee_officer', 'Committee Officer', 'Committee activities and schedules', true);

insert into public.permissions (key, module, action, description)
select m.module || '.' || a.action, m.module, a.action,
       initcap(a.action) || ' ' || replace(m.module, '_', ' ')
from (values ('members'),('applications'),('roles'),('permissions'),('theater'),('films'),('events'),('tickets'),
             ('finance'),('gallery'),('content'),('announcements'),('organization'),('timeline'),('reports'),
             ('audit'),('settings'),('inquiries')) as m(module)
cross join (values ('view'),('manage')) as a(action)
where not (m.module in ('reports','audit') and a.action = 'manage');

do $$
declare
  grants jsonb := '{
   "president": ["members.view","applications.*","roles.view","theater.*","films.*","events.*","tickets.view","finance.view","gallery.*","content.*","announcements.*","organization.*","timeline.*","reports.view","audit.view","inquiries.*","settings.view"],
   "vice_president": ["members.view","applications.view","theater.view","films.view","events.*","tickets.view","gallery.view","content.view","announcements.*","organization.view","timeline.view","reports.view","inquiries.view"],
   "secretary": ["members.view","applications.*","events.*","announcements.*","content.*","organization.*","timeline.*","reports.view","inquiries.*"],
   "treasurer": ["members.view","finance.*","tickets.view","reports.view","events.view"],
   "membership_officer": ["members.*","applications.*","organization.view","reports.view","events.view","announcements.view","inquiries.view"],
   "production_manager": ["theater.*","films.*","events.*","tickets.view","gallery.view","announcements.view","timeline.view"],
   "ticketing_officer": ["tickets.*","theater.view","films.view","events.view","finance.view"],
   "public_relations_officer": ["announcements.*","content.*","gallery.*","timeline.*","organization.view","events.view","theater.view","films.view","inquiries.*"],
   "media_gallery_manager": ["gallery.*","content.view","theater.view","films.view","events.view"],
   "committee_officer": ["members.view","events.*","announcements.view","organization.view"]
  }'::jsonb;
  rk text; pat text;
begin
  insert into public.role_permissions (role_id, permission_id)
  select r.id, p.id from public.roles r cross join public.permissions p where r.key = 'super_admin';
  for rk in select jsonb_object_keys(grants) loop
    for pat in select jsonb_array_elements_text(grants -> rk) loop
      insert into public.role_permissions (role_id, permission_id)
      select r.id, p.id from public.roles r, public.permissions p
      where r.key = rk and (p.key = pat or (pat like '%.*' and p.module = split_part(pat, '.', 1)))
      on conflict do nothing;
    end loop;
  end loop;
end $$;

-- Seeding is not an administrative action: start with a clean audit trail.
delete from public.audit_logs;

-- ---------------------------------------------------------------------
-- 6. STORAGE
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 3145728, array['image/jpeg','image/png','image/webp']),
  ('media', 'media', true, 8388608, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text and public.is_active_account());
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text and public.is_active_account());
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin_user());
create policy media_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_admin_user());
create policy media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin_user());

-- ---------------------------------------------------------------------
-- 7. REALTIME
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table public.notifications, public.membership_applications,
  public.announcements, public.events;
