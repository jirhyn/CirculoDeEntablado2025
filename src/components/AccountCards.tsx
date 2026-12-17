import { useState } from "react";
import { Alert, Button, Card, Field, useToast } from "./ui";
import { PasswordInput } from "@/pages/Login";
import { errorMessage, supabase } from "@/lib/supabase";
import { passwordIssues } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";

export function ChangePasswordCard() {
  const toast = useToast();
  const { access } = useAuth();
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (!current) return setError("Enter your current password.");
    const issue = passwordIssues(pw);
    if (issue) return setError(issue);
    if (pw !== pw2) return setError("The new passwords do not match.");
    if (pw === current) return setError("Choose a password different from your current one.");
    setBusy(true);
    try {
      // Re-verify the current password before changing it
      const { error: verifyErr } = await supabase.auth.signInWithPassword({ email: access?.email ?? "", password: current });
      if (verifyErr) throw new Error("Your current password is incorrect.");
      const { error: err } = await supabase.auth.updateUser({ password: pw });
      if (err) throw new Error(err.message);
      toast("success", "Password changed.");
      setCurrent(""); setPw(""); setPw2("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="font-display text-lg font-bold text-stone-900">Change password</h2>
      <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Current password" htmlFor="cp-cur"><PasswordInput id="cp-cur" value={current} onChange={setCurrent} autoComplete="current-password" /></Field>
        <Field label="New password" htmlFor="cp-new" hint="At least 10 characters with upper & lower case letters and a number."><PasswordInput id="cp-new" value={pw} onChange={setPw} autoComplete="new-password" /></Field>
        <Field label="Confirm new password" htmlFor="cp-new2"><PasswordInput id="cp-new2" value={pw2} onChange={setPw2} autoComplete="new-password" /></Field>
        <Button type="submit" loading={busy}>Update password</Button>
      </form>
    </Card>
  );
}
