import { Navigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { Spinner } from "./ui";
import { Link } from "react-router-dom";
import { Icon } from "./Icon";

export function FullPageSpinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink-950 text-gold-400" role="status" aria-label="Loading">
      <Spinner className="h-8 w-8" />
    </div>
  );
}

/** Guards a whole portal. Access is decided by the role flags returned from the database (get_my_access). */
export function RequirePortal({ kind, children }: { kind: "admin" | "member"; children: ReactNode }) {
  const { loading, access, session } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!session || !access) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  const ok = kind === "admin" ? access.is_admin : access.is_member;
  if (!ok) {
    // Signed in, but the wrong portal → send them to the one they are authorised for.
    return <Navigate to={access.is_admin ? "/admin/dashboard" : access.is_member ? "/member/dashboard" : "/unauthorized"} replace />;
  }
  return <>{children}</>;
}

/** Guards an individual admin module by permission. The database enforces the same rule through RLS. */
export function RequirePermission({ perm, children }: { perm: string; children: ReactNode }) {
  const { can } = useAuth();
  if (!can(perm)) return <AccessDenied />;
  return <>{children}</>;
}

export function AccessDenied() {
  const { home } = useAuth();
  return (
    <div className="mx-auto max-w-md rounded-xl border border-stone-200 bg-white p-8 text-center shadow-sm">
      <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
        <Icon name="lock" />
      </span>
      <h1 className="font-display text-xl font-bold text-stone-900">Access restricted</h1>
      <p className="mt-2 text-sm text-stone-600">
        Your assigned administrator role does not include this module. Contact a Super Administrator if you believe this is a mistake.
      </p>
      <Link to={home} className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-crimson-600 px-4 text-sm font-semibold text-white hover:bg-crimson-700">
        Back to dashboard
      </Link>
    </div>
  );
}
