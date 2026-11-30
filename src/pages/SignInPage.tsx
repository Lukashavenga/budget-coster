import { useEffect, useRef, useState } from 'react';
import { Fog } from '../components/Shell';
import { AuthRequestError, sendCode, setLocalOnly, signInWithCode, useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';

/**
 * Sign in or create an account with one emailed code. The email also has a "Sign in" button that
 * opens /#/signin?email=…&code=… and submits the same code here.
 */

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

/** Cloudflare Turnstile, the bot check in front of "Email me a code". Nothing when no site key is set (local dev). */
function useTurnstile(enabled: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const [token, setToken] = useState<string | null>(null);
  const id = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!enabled || !SITE_KEY) return;
    let cancelled = false;
    const render = () => {
      if (cancelled || !box.current || !window.turnstile || id.current) return;
      id.current = window.turnstile.render(box.current, {
        sitekey: SITE_KEY,
        theme: 'dark',
        size: 'flexible',
        callback: (t: string) => setToken(t),
        'expired-callback': () => setToken(null),
        'error-callback': () => setToken(null),
      });
    };
    if (window.turnstile) render();
    else if (!document.getElementById('cf-turnstile')) {
      const s = document.createElement('script');
      s.id = 'cf-turnstile';
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = render;
      document.head.appendChild(s);
    } else document.getElementById('cf-turnstile')!.addEventListener('load', render);
    return () => {
      cancelled = true;
      if (id.current) window.turnstile?.remove(id.current);
      id.current = undefined;
    };
  }, [enabled]);

  const reset = () => { setToken(null); if (id.current) window.turnstile?.reset(id.current); };
  return { box, token, needed: !!SITE_KEY, reset };
}

/** Email and code from a magic link (#/signin?email=…&code=…), if this page was opened from one. */
function fromLink(): { email: string; code: string } | null {
  const m = window.location.hash.match(/^#\/?signin\?(.*)$/);
  if (!m) return null;
  const q = new URLSearchParams(m[1]);
  const email = q.get('email') ?? '';
  const code = q.get('code') ?? '';
  return email && /^\d{6}$/.test(code) ? { email, code } : null;
}

const clearLink = () => history.replaceState(null, '', window.location.pathname + '#/budget');

function message(e: unknown): string {
  if (e instanceof AuthRequestError) {
    if (e.status === 429) return 'Too many tries. Wait a few minutes and try again.';
    if (e.code === 'INVALID_OTP') return "That code isn't right. Check the email and try again.";
    if (e.code === 'OTP_EXPIRED') return 'That code has expired. Ask for a new one.';
    if (e.code === 'TOO_MANY_ATTEMPTS') return 'Too many wrong codes. Ask for a new one.';
    if (e.code === 'not_configured') return "Sign-in isn't set up on this server yet.";
    if (/captcha/i.test(e.message) || e.code === 'VERIFICATION_FAILED' || e.code === 'MISSING_RESPONSE') return 'The bot check failed. Try again.';
  }
  return 'Something went wrong. Check your connection and try again.';
}

export function SignInPage() {
  const { refresh } = useAuth();
  const link = useRef(fromLink());
  const [step, setStep] = useState<'email' | 'code'>(link.current ? 'code' : 'email');
  const [email, setEmail] = useState(link.current?.email ?? '');
  const [code, setCode] = useState(link.current?.code ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const captcha = useTurnstile(step === 'email');

  const verify = async (mail: string, otp: string) => {
    setBusy(true);
    setErr(null);
    try {
      await signInWithCode(mail.trim().toLowerCase(), otp.trim());
      haptic('success');
      setLocalOnly(false);
      clearLink();
      await refresh();
    } catch (e) {
      haptic('error');
      setErr(message(e));
      setBusy(false);
    }
  };

  // Opened from the email's button: sign in straight away.
  useEffect(() => {
    if (link.current) void verify(link.current.email, link.current.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async () => {
    const mail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { setErr('Enter a valid email address.'); haptic('error'); return; }
    if (captcha.needed && !captcha.token) { setErr('Wait for the bot check to finish.'); return; }
    setBusy(true);
    setErr(null);
    try {
      await sendCode(mail, captcha.token ?? undefined);
      setEmail(mail);
      setCode('');
      setStep('code');
      haptic('success');
    } catch (e) {
      haptic('error');
      setErr(message(e));
      captcha.reset();
    } finally {
      setBusy(false);
    }
  };

  const tryLocal = () => {
    setLocalOnly(true);
    clearLink();
    window.location.reload();
  };

  return (
    <>
      <Fog />
      <main className="auth-page">
        <section className="glass auth-card">
          <div className="brand auth-brand">
            <span className="brand-mark">€</span>
            <span className="brand-name">Coster <i>Budget</i></span>
          </div>

          {step === 'email' ? (
            <form className="auth-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <div className="head-stack">
                <h1>Sign in or sign up</h1>
                <p className="muted">We'll email you a sign-in link and code. No password needed.</p>
              </div>
              <label className="auth-label" htmlFor="auth-email">Email</label>
              <input id="auth-email" className="field" type="email" inputMode="email" autoComplete="email" autoFocus
                value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              {captcha.needed && <div ref={captcha.box} className="auth-captcha" />}
              <button className="btn btn-primary" type="submit" disabled={busy || !email.trim()}>{busy ? 'Sending…' : 'Email me a code'}</button>
              {err && <span className="notice err" role="alert">{err}</span>}
            </form>
          ) : (
            <form className="auth-form" onSubmit={(e) => { e.preventDefault(); void verify(email, code); }}>
              <div className="head-stack">
                <h1>Check your email</h1>
                <p className="muted">Tap <b>Sign in</b> in the email we sent to <b>{email}</b>, or type its 6-digit code here.</p>
              </div>
              <label className="auth-label" htmlFor="auth-code">Code</label>
              <input id="auth-code" className="field auth-code" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6}
                value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" />
              <button className="btn btn-primary" type="submit" disabled={busy || code.length !== 6}>{busy ? 'Signing in…' : 'Sign in'}</button>
              {err && <span className="notice err" role="alert">{err}</span>}
              <button type="button" className="link-btn auth-back" onClick={() => { clearLink(); link.current = null; setStep('email'); setErr(null); }}>Use another email or get a new code</button>
            </form>
          )}

          <div className="auth-local">
            <button type="button" className="link-btn" onClick={tryLocal}>Try it on this device without an account</button>
            <span className="foot-note">Your budget stays in this browser only. You can create an account later and bring it along.</span>
          </div>
        </section>
        <p className="foot-note auth-foot">Budgets are encrypted on your device with a passphrase only you know. We can't read them.</p>
      </main>
    </>
  );
}
