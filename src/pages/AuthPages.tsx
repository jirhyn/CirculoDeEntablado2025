import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthShell, PasswordInput } from "./Login";
import { Alert, Button, Field, inputCls, SetupNotice } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { isEmail, passwordIssues } from "@/lib/utils";
import { Spinner } from "@/components/ui";

export function ForgotPassword() {
  const { configured } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isEmail(email)) return setError("Enter a valid email address.");
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/set-password` });
    setBusy(false);
    if (err) {
      if (/failed to fetch|network/i.test(err.message)) return setError("Network problem — please check your connection and try again.");
      if (/rate limit|too many|seconds/i.test(err.message)) return setError("Please wait a moment before requesting another email.");
      return setError("We could not send the reset email right now. Please contact a Circulo De Entablado administrator.");
    }
    setSent(true); // Same message whether or not the account exists (prevents account enumeration)
  };

  return (
    <AuthShell title="Reset your password" subtitle="Enter your registered email and we'll send you a secure link.">
      {!configured && <div className="mb-4"><SetupNotice /></div>}
      {sent ? (
        <div className="space-y-4">
          <Alert tone="success" title="Check your inbox">
            If an account exists for <strong>{email}</strong>, password reset instructions are on their way.
          </Alert>
          <Link to="/login" className="flex min-h-11 items-center justify-center rounded-lg bg-stone-200 font-semibold text-stone-900 hover:bg-stone-300">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Email address" htmlFor="fp-email" required>
            <input id="fp-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="you@example.com" />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!configured}>Send reset link</Button>
          <Link to="/login" className="block text-center text-sm font-semibold text-crimson-600 hover:underline">Back to sign in</Link>
        </form>
      )}
    </AuthShell>
  );
}

/** Landing page for invitation and password-recovery links. Members set their own password here. */
export function SetPassword() {
  const { session, loading, refreshAccess, signOut } = useAuth();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [waited, setWaited] = useState(false);
  const linkError = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("error_description");

  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const issue = passwordIssues(pw);
    if (issue) return setError(issue);
    if (pw !== pw2) return setError("The two passwords do not match.");
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password: pw });
    if (err) {
      setBusy(false);
      return setError(/same password/i.test(err.message) ? "Choose a password you have not used before." : err.message);
    }
    await supabase.rpc("activate_my_account");
    const acc = await refreshAccess();
    setBusy(false);
    if (acc) return navigate(acc.is_admin ? "/admin/dashboard" : "/member/dashboard", { replace: true });
    await signOut();
    navigate("/login", { replace: true });
  };

  if (loading || (!session && !waited && !linkError))
    return (
      <AuthShell title="One moment…" subtitle="Verifying your secure link.">
        <div className="flex justify-center py-6 text-crimson-600"><Spinner className="h-8 w-8" /></div>
      </AuthShell>
    );

  if (!session)
    return (
      <AuthShell title="Link not valid" subtitle="This invitation or reset link is invalid or has expired.">
        <Alert tone="error">{linkError ?? "Request a new link and try again."}</Alert>
        <div className="mt-4 grid gap-2">
          <Link to="/forgot-password" className="flex min-h-11 items-center justify-center rounded-lg bg-crimson-600 font-semibold text-white hover:bg-crimson-700">Request a new link</Link>
          <Link to="/login" className="flex min-h-11 items-center justify-center rounded-lg bg-stone-200 font-semibold text-stone-900">Back to sign in</Link>
        </div>
      </AuthShell>
    );

  return (
    <AuthShell title="Set your password" subtitle="Choose a strong password to activate and secure your account.">
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="New password" htmlFor="np" hint="At least 10 characters with upper & lower case letters and a number." required>
          <PasswordInput id="np" value={pw} onChange={setPw} autoComplete="new-password" />
        </Field>
        <Field label="Confirm password" htmlFor="np2" required>
          <PasswordInput id="np2" value={pw2} onChange={setPw2} autoComplete="new-password" />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Save password &amp; continue</Button>
      </form>
    </AuthShell>
  );
}

export function Unauthorized() {
  const { home, access, signOut } = useAuth();
  return (
    <AuthShell title="Access denied" subtitle="Your account does not have access to this area.">
      <div className="grid gap-2">
        {access && <Link to={home} className="flex min-h-11 items-center justify-center rounded-lg bg-crimson-600 font-semibold text-white">Go to my dashboard</Link>}
        <button onClick={() => void signOut()} className="flex min-h-11 items-center justify-center rounded-lg bg-stone-200 font-semibold text-stone-900">Sign out</button>
      </div>
    </AuthShell>
  );
}

export function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-20 text-center">
      <p className="font-display text-6xl font-bold text-gold-400">404</p>
      <h1 className="mt-3 font-display text-2xl font-bold text-white">This scene was cut</h1>
      <p className="mt-2 text-stone-400">The page you are looking for doesn't exist.</p>
      <Link to="/" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-gold-400 px-5 font-semibold text-ink-950 hover:bg-gold-300">Back to the lobby</Link>
    </div>
  );
}
