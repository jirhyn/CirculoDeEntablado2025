# Circulo De Entablado

Theater & film organization website with a Member Portal and an Admin Portal.

**Stack:** Vite · React · TypeScript · Tailwind CSS · Supabase (Auth, Postgres + RLS, Storage, Realtime, Edge Functions) · Vercel.

## Access model

| Who | How they get in | Lands on |
| --- | --- | --- |
| Public visitor | no account | public site (`/`) |
| Member | account **created by an administrator** (secure invitation) | `/member/dashboard` |
| Administrator (any of the 11 roles) | account + admin role assigned by a Super Administrator | `/admin/dashboard` |

* There is **one** login page: `/login`. Role is detected after sign-in from the database (`get_my_access()` RPC) — never from frontend-only conditions.
* There is no sign-up / create-account anywhere. The public **Join Us** form only stores a *Pending* application. Approving it does not create a login; an administrator creates the account in **Admin → Member Accounts**.
* Members receive an invitation email and set their own password at `/set-password`. Passwords are never generated, shown or stored by the app.
* Deactivate / suspend / archive: profile status changes, the auth user is banned (no token refresh) and sessions are deleted — all inside the Edge Function. RLS also stops data access instantly because every policy checks `account_status = 'active'`.
* Admin permissions (`<module>.view` / `<module>.manage`) are stored in `roles`, `permissions`, `role_permissions`, `user_roles` and enforced by RLS. The Super Administrator edits them at `/admin/permissions`.

## Setup

### 1. Create the Supabase project
1. Create a project at supabase.com.
2. **SQL Editor → run** `supabase/migrations/0001_circulo_schema.sql` (tables, RLS, functions, triggers, seed roles/permissions, storage buckets, realtime).
3. **Authentication → Providers → Email**: keep Email enabled and **disable "Allow new users to sign up"** (accounts are admin-created only).
4. **Authentication → URL Configuration**: set *Site URL* to your Vercel URL and add `https://YOUR-APP.vercel.app/set-password` (and `http://localhost:5173/set-password`) to *Redirect URLs*.
5. **Authentication → Emails → SMTP Settings**: configure a real SMTP provider. Supabase's built-in mailer only delivers to your own team members. **Without SMTP, invitations cannot be delivered** — the app will tell the administrator the account was *not* created instead of pretending an email was sent.

### 2. Deploy the Edge Function (privileged operations)
```bash
npm i -g supabase
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase secrets set SITE_URL=https://YOUR-APP.vercel.app
supabase functions deploy member-admin
```
`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically into the function. The service-role key is **never** used in the frontend.

The function verifies the caller's JWT, checks `members.manage` from the database, validates input, checks duplicate emails / student numbers, invites the user, creates the profile + member row + `member` role (rolling back on failure), and writes to `audit_logs` and `membership_history`. Administrator accounts can only be modified by a Super Administrator.

### 3. Create the first Super Administrator
1. **Authentication → Users → Add user** (email + password, tick *Auto Confirm*).
2. In the SQL Editor run:
   ```sql
   select public.bootstrap_super_admin('you@example.com');
   ```
   (This works only once, while no Super Administrator exists.)
3. Sign in at `/login`. Use **Admin → Admin Roles** to assign roles to other officers (their accounts are created the same way, or as members first and then given a role).

### 4. Run locally
```bash
cp .env.example .env.local   # fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```

### 5. Deploy to Vercel
Import the repo, framework preset **Vite**, add the two `VITE_SUPABASE_*` environment variables. `vercel.json` already contains the SPA rewrite and security headers.

## Database overview
`profiles`, `members`, `roles`, `permissions`, `user_roles`, `role_permissions`, `membership_applications`, `membership_history`, `membership_renewals`, `audit_logs` plus content tables: `productions`, `films`, `events`, `ticket_types`, `finance_records`, `gallery_items`, `timeline_items`, `org_officers`, `committees`, `site_content`, `announcements`, `resources`, `inquiries`, `attendance`, `assignments`, `feedback`, `notifications`.

Key security properties (verified against a local Postgres):
* `members`, `membership_history`, `audit_logs` have **no** client write policies; writes only happen in the Edge Function or `SECURITY DEFINER` triggers.
* `profiles` is column-restricted: users may only update `full_name`, `contact_number`, `avatar_url` and preference JSON — never `account_status` or email.
* Nobody can edit their own roles; the last Super Administrator and the Super Administrator permission set are protected by triggers.
* Public visitors read only published rows; members-only content requires an active member account; applications/inquiries are insert-only for the public.
* Administrative table changes are written to `audit_logs` by triggers.

## Routes
Public: `/`, `/theater`, `/film`, `/events`, `/tickets`, `/announcements`, `/gallery`, `/about`, `/join`, `/contact`
Auth: `/login`, `/forgot-password`, `/set-password`
Member: `/member/{dashboard,profile,membership,activities,calendar,rehearsals,roles,auditions,volunteer,workshops,announcements,directory,resources,documents,gallery,feedback,settings}`
Admin: `/admin/{dashboard,members,applications,roles,permissions,theater,films,events,assignments,tickets,finance,gallery,content,announcements,organization,timeline,inquiries,reports,audit-logs,settings}`
