import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured, setRememberPreference, supabase } from "@/lib/supabase";

export interface Access {
  allowed: boolean;
  reason?: string | null;
  account_status?: string;
  full_name?: string;
  email?: string;
  avatar_url?: string | null;
  roles: { key: string; name: string; is_admin: boolean }[];
  permissions: string[];
  is_admin: boolean;
  is_member: boolean;
  member_id?: string | null;
  membership_status?: string | null;
}

type SignInResult = { ok: true; redirect: string } | { ok: false; message: string };

interface AuthState {
  loading: boolean;
  configured: boolean;
  session: Session | null;
  access: Access | null;
  sessionExpired: boolean;
  signIn: (email: string, password: string, remember: boolean) => Promise<SignInResult>;
  signOut: () => Promise<void>;
  refreshAccess: () => Promise<Access | null>;
  can: (permission: string) => boolean;
  home: string;
}

const AuthContext = createContext<AuthState | null>(null);

export const denialMessage = (reason?: string | null) => {
  switch (reason) {
    case "pending_activation":
      return "Your account has not been activated yet. Open the invitation email from your administrator and set your password first.";
    case "disabled":
      return "This account has been deactivated or suspended. Please contact a Circulo De Entablado administrator.";
    case "membership_inactive":
      return "Your membership is not currently active, so Member Portal access is unavailable. Please contact the Membership Officer.";
    case "no_role":
    case "no_profile":
      return "This account has no approved access to the portal. Accounts are created by administrators — please contact the Membership Officer.";
    default:
      return "You are not authorised to access the portal.";
  }
};

const authErrorMessage = (message: string) => {
  if (/invalid login credentials/i.test(message)) return "Incorrect email or password.";
  if (/email not confirmed/i.test(message))
    return "Your account activation is incomplete. Use the link in your invitation email to set a password.";
  if (/banned/i.test(message)) return "This account has been deactivated. Please contact an administrator.";
  if (/rate limit|too many/i.test(message)) return "Too many attempts. Please wait a few minutes and try again.";
  if (/failed to fetch|network/i.test(message)) return "Network problem — please check your connection and try again.";
  return message;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [access, setAccess] = useState<Access | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const explicitSignOut = useRef(false);
  const hadSession = useRef(false);
  const signingIn = useRef(false);

  const fetchAccess = useCallback(async (s: Session | null): Promise<Access | null> => {
    if (!s) {
      setAccess(null);
      return null;
    }
    const { data, error } = await supabase.rpc("get_my_access");
    if (error) return null; // transient failure: keep previous state, RLS still protects data
    const acc = data as Access;
    if (signingIn.current || (!acc.allowed && acc.reason === "unauthenticated")) return null; // signIn() handles its own verdict
    const onActivation = window.location.pathname.startsWith("/set-password");
    if (!acc.allowed && !(onActivation && acc.reason === "pending_activation")) {
      explicitSignOut.current = true;
      sessionStorage.setItem("ce_denied", acc.reason ?? "");
      await supabase.auth.signOut();
      setAccess(null);
      return null;
    }
    setAccess(acc.allowed ? acc : null);
    return acc.allowed ? acc : null;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let mounted = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        hadSession.current = !!data.session;
        await fetchAccess(data.session);
      })
      .finally(() => mounted && setLoading(false));

    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "SIGNED_OUT") {
        setAccess(null);
        if (!explicitSignOut.current && hadSession.current) setSessionExpired(true);
        explicitSignOut.current = false;
        hadSession.current = false;
        return;
      }
      if (s) hadSession.current = true;
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        setTimeout(() => void fetchAccess(s), 0); // never await Supabase calls inside this callback
      }
    });

    // Re-verify access when the user returns to the tab, so deactivations apply quickly.
    const onVisible = () => {
      if (document.visibilityState === "visible")
        supabase.auth.getSession().then(({ data }) => data.session && void fetchAccess(data.session));
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchAccess]);

  const signIn = useCallback<AuthState["signIn"]>(async (email, password, remember) => {
    setSessionExpired(false);
    setRememberPreference(remember);
    signingIn.current = true;
    sessionStorage.removeItem("ce_denied");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return { ok: false, message: authErrorMessage(error.message) };
      const { data, error: rpcError } = await supabase.rpc("get_my_access");
      if (rpcError || !data) {
        explicitSignOut.current = true;
        await supabase.auth.signOut();
        return { ok: false, message: "We could not verify your access right now. Please try again." };
      }
      const acc = data as Access;
      if (!acc.allowed) {
        explicitSignOut.current = true;
        await supabase.auth.signOut();
        return { ok: false, message: denialMessage(acc.reason) };
      }
      setAccess(acc);
      return { ok: true, redirect: acc.is_admin ? "/admin/dashboard" : "/member/dashboard" };
    } catch (e) {
      return { ok: false, message: authErrorMessage(e instanceof Error ? e.message : "Network problem") };
    } finally {
      setTimeout(() => { signingIn.current = false; }, 400);
    }
  }, []);

  const signOut = useCallback(async () => {
    explicitSignOut.current = true;
    await supabase.auth.signOut();
    setAccess(null);
    setSession(null);
  }, []);

  const refreshAccess = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    return fetchAccess(data.session);
  }, [fetchAccess]);

  const value = useMemo<AuthState>(
    () => ({
      loading,
      configured: isSupabaseConfigured,
      session,
      access,
      sessionExpired,
      signIn,
      signOut,
      refreshAccess,
      can: (p: string) => !!access?.permissions.includes(p),
      home: access?.is_admin ? "/admin/dashboard" : "/member/dashboard",
    }),
    [loading, session, access, sessionExpired, signIn, signOut, refreshAccess],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
