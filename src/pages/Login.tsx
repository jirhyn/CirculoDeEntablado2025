import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth, denialMessage } from "@/context/AuthContext";
import { Alert, Button, Field, inputCls, SetupNotice } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { Logo, LogoMark } from "@/components/Logo";
import { getRememberPreference } from "@/lib/supabase";
import { isEmail } from "@/lib/utils";

export const HERO_IMG = "https://images.pexels.com/photos/4722577/pexels-photo-4722577.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1000&w=1800";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-ink-950 px-4 py-8 sm:px-6">
      <img src={HERO_IMG} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
      <div className="absolute inset-0 bg-gradient-to-b from-ink-950/80 via-ink-950/70 to-ink-950" aria-hidden="true" />
      <div className="spotlight absolute inset-0" aria-hidden="true" />
      <div className="fade-up relative w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link to="/" aria-label="Back to the Circulo De Entablado website">
            <LogoMark className="h-16 w-16 sm:h-20 sm:w-20" />
          </Link>
          <p className="mt-3 font-display text-lg font-bold text-white">Circulo De Entablado</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white p-5 shadow-2xl shadow-black/50 sm:p-8">
          <h1 className="font-display text-2xl font-bold text-stone-900">{title}</h1>
          <p className="mt-1 text-sm text-stone-600">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
        <p className="mt-5 text-center text-sm text-stone-400">
          <Link to="/" className="inline-flex items-center gap-1.5 hover:text-white">
            <Icon name="chevronLeft" className="h-4 w-4" /> Back to website
          </Link>
        </p>
      </div>
    </div>
  );
}

export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={inputCls + " pr-12"}
        placeholder="••••••••••"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-stone-500 hover:text-stone-800"
      >
        <Icon name={show ? "eyeOff" : "eye"} className="h-5 w-5" />
      </button>
    </div>
  );
}

export default function Login() {
  const { signIn, access, loading, configured, sessionExpired, home } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(getRememberPreference());
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const denied = sessionStorage.getItem("ce_denied");
    if (denied !== null) {
      sessionStorage.removeItem("ce_denied");
      setNotice(denialMessage(denied));
    }
  }, []);

  if (!loading && access) return <Navigate to={home} replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!isEmail(email)) next.email = "Enter a valid email address.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;
    setSubmitting(true);
    const result = await signIn(email, password, remember);
    setSubmitting(false);
    if (!result.ok) {
      setFormError(result.message);
      setPassword("");
      return;
    }
    // Role-based redirect: members → /member/dashboard, administrators → /admin/dashboard.
    // A previously requested page is honoured only when it belongs to the user's portal.
    const from = (location.state as { from?: string } | null)?.from;
    const portal = result.redirect.startsWith("/admin") ? "/admin" : "/member";
    navigate(from && from.startsWith(portal) ? from : result.redirect, { replace: true });
  };

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to continue to your Circulo De Entablado portal.">
      {!configured && <div className="mb-4"><SetupNotice /></div>}
      {sessionExpired && !formError && <Alert tone="warning" className="mb-4">Your session has ended. Please sign in again.</Alert>}
      {notice && !formError && <Alert tone="warning" className="mb-4">{notice}</Alert>}
      {formError && <Alert tone="error" className="mb-4">{formError}</Alert>}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="Email address" htmlFor="email" error={errors.email} required>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!errors.email}
            className={inputCls}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password} required>
          <PasswordInput id="password" value={password} onChange={setPassword} autoComplete="current-password" invalid={!!errors.password} />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-stone-700">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded border-stone-300 accent-crimson-600" />
            Keep me signed in
          </label>
          <Link to="/forgot-password" className="text-sm font-semibold text-crimson-600 hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={submitting} disabled={!configured}>
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-6 border-t border-stone-200 pt-4 text-center text-xs leading-relaxed text-stone-500">
        Member and administrator accounts are issued by the organization. Not a member yet?{" "}
        <Link to="/join" className="font-semibold text-crimson-600 hover:underline">Learn about membership</Link>.
      </p>
      <div className="mt-4 flex justify-center sm:hidden"><Logo light={false} compact /></div>
    </AuthShell>
  );
}
