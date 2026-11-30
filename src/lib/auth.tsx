import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { forgetKeys } from './crypto';
import { wipeLocal } from './store';
import { IS_DEMO } from './env';

/**
 * Who is signed in. Talks to Better Auth under /api/auth with plain fetch; the session itself is an
 * httpOnly cookie. When there is no API at all (plain `vite` dev server, opened from a file) the app
 * runs local-only, as before accounts existed.
 */

export interface User { id: string; email: string }

export type AuthState =
  | { status: 'loading' }
  | { status: 'no-api' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: User };

interface Auth {
  state: AuthState;
  refresh: () => Promise<void>;
  /** Signs out on the server and forgets this browser's copy and key. Reloads the page. */
  signOut: () => Promise<void>;
}

const Ctx = createContext<Auth | null>(null);

const LOCAL_FLAG = 'coster-budget:local-only';
/** Last signed-in user, so the app still opens from this browser's copy when offline. */
const LAST_USER = 'coster-budget:user';
const rememberUser = (u: User | null) => {
  try { if (u) localStorage.setItem(LAST_USER, JSON.stringify(u)); else localStorage.removeItem(LAST_USER); } catch { /* blocked */ }
};
const lastUser = (): User | null => { try { return JSON.parse(localStorage.getItem(LAST_USER) ?? 'null'); } catch { return null; } };
export const isLocalOnly = () => { try { return localStorage.getItem(LOCAL_FLAG) === '1'; } catch { return false; } };
export const setLocalOnly = (on: boolean) => {
  try { if (on) localStorage.setItem(LOCAL_FLAG, '1'); else localStorage.removeItem(LOCAL_FLAG); } catch { /* blocked */ }
};

export class AuthRequestError extends Error {
  constructor(message: string, readonly code?: string, readonly status?: number) { super(message); }
}

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`/api/auth${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    credentials: 'same-origin',
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { message?: string; code?: string; error?: string };
  if (!res.ok) throw new AuthRequestError(json.message ?? json.error ?? `HTTP ${res.status}`, json.code ?? json.error, res.status);
  return json;
}

export const sendCode = (email: string, captchaToken?: string) =>
  post('/email-otp/send-verification-otp', { email, type: 'sign-in' }, captchaToken ? { 'x-captcha-response': captchaToken } : {});

export const signInWithCode = (email: string, otp: string) => post('/sign-in/email-otp', { email, otp });

/** Clears everything this browser holds for the budget: the copy, its sync state and remembered keys. */
export async function forgetThisDevice() {
  wipeLocal();
  rememberUser(null);
  setLocalOnly(false);
  await forgetKeys();
}

/** Deletes the account and its encrypted budget. Needs a sign-in from the last day. */
export async function deleteAccount() {
  await post('/delete-user', {});
  await forgetThisDevice();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const refresh = useCallback(async () => {
    if (IS_DEMO) { setState({ status: 'no-api' }); return; } // the demo never talks to a server
    try {
      const res = await fetch('/api/auth/get-session', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!(res.headers.get('Content-Type') ?? '').includes('application/json')) { setState({ status: 'no-api' }); return; }
      const body = (await res.json()) as { user?: { id: string; email: string } } | null;
      const user = body?.user ? { id: body.user.id, email: body.user.email } : null;
      if (user && lastUser()?.id !== user.id) rememberUser(user);
      setState(user ? { status: 'signed-in', user } : { status: 'signed-out' });
    } catch {
      // Offline: keep the app usable from this browser's copy if we were signed in before.
      const u = lastUser();
      setState((s) => (s.status !== 'loading' ? s : u ? { status: 'signed-in', user: u } : { status: 'signed-out' }));
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const signOut = useCallback(async () => {
    await post('/sign-out', {}).catch(() => { /* already gone */ });
    await forgetThisDevice();
    window.location.hash = '';
    window.location.reload();
  }, []);

  return <Ctx.Provider value={{ state, refresh, signOut }}>{children}</Ctx.Provider>;
}

export function useAuth(): Auth {
  const a = useContext(Ctx);
  if (!a) throw new Error('useAuth must be used inside AuthProvider');
  return a;
}
