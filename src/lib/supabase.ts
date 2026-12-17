import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** True when the Vite env vars are present. Only the PUBLIC anon key is ever used in the browser. */
export const isSupabaseConfigured = Boolean(url && anonKey);

// "Remember me": persist the session in localStorage, otherwise keep it for this browser tab only.
const REMEMBER_KEY = "ce_remember_session";
export const getRememberPreference = () => {
  try {
    return localStorage.getItem(REMEMBER_KEY) !== "0";
  } catch {
    return true;
  }
};
export const setRememberPreference = (value: boolean) => {
  try {
    localStorage.setItem(REMEMBER_KEY, value ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
};

const sessionStorageAdapter = {
  getItem: (key: string) => sessionStorage.getItem(key) ?? localStorage.getItem(key),
  setItem: (key: string, value: string) => {
    if (getRememberPreference()) {
      sessionStorage.removeItem(key);
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
      sessionStorage.setItem(key, value);
    }
  },
  removeItem: (key: string) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  },
};

export const supabase = createClient(url ?? "https://not-configured.supabase.co", anonKey ?? "not-configured", {
  auth: {
    storage: sessionStorageAdapter,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

/** Unwraps a Supabase response, throwing a readable error. */
export async function unwrap<T>(
  promise: PromiseLike<{ data: T | null; error: { message: string } | null }>,
): Promise<T> {
  const { data, error } = await promise;
  if (error) throw new Error(error.message);
  return data as T;
}

/** Untyped RPC helper (no generated DB types in this project). */
export const safeRpc = (fn: string, args?: Record<string, unknown>) =>
  (supabase as unknown as { rpc: (f: string, a?: Record<string, unknown>) => PromiseLike<{ data: any; error: { message: string } | null }> }).rpc(fn, args);

export function errorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : typeof e === "string" ? e : "Something went wrong.";
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg))
    return "Network problem — please check your internet connection and try again.";
  if (/jwt expired|invalid jwt/i.test(msg)) return "Your session has expired. Please sign in again.";
  if (/row-level security|permission denied/i.test(msg)) return "You do not have permission to do that.";
  if (/duplicate key/i.test(msg)) return "A record with these details already exists.";
  return msg;
}

/** Calls the trusted `member-admin` Edge Function (service-role operations happen server-side only). */
export async function callMemberAdmin<T = Record<string, unknown>>(
  payload: Record<string, unknown>,
): Promise<{ ok: true; message?: string } & T> {
  const { data, error } = await supabase.functions.invoke("member-admin", { body: payload });
  if (error) {
    let message = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      try {
        const body = await ctx.json();
        if (body?.error) message = body.error;
      } catch {
        /* ignore */
      }
    }
    if (/failed to send a request|failed to fetch/i.test(message))
      message =
        "Could not reach the member-admin Edge Function. Make sure it is deployed (supabase functions deploy member-admin) and that you are online.";
    throw new Error(message);
  }
  if (data && data.ok === false) throw new Error(data.error ?? "Operation failed.");
  return data;
}
