import { betterAuth } from 'better-auth';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { captcha } from 'better-auth/plugins/captcha';

/**
 * Accounts and sign-in, run by Better Auth inside these Pages Functions with its tables in D1.
 *
 * Sign-in is by email only: one email carries a "Sign in" link and the same 6-digit code typed by hand
 * (the link opens /#/signin?email=…&code=… and submits that code). No passwords exist.
 * Sessions are httpOnly, same-site cookies; page scripts never see a token.
 *
 * Fails closed: in production a missing secret, email key or Turnstile key means no sign-in at all.
 * LOCAL_DEV=1 (only in .dev.vars) writes codes to the server log and skips email and Turnstile.
 */

export interface Env {
  DB: D1Database;
  BETTER_AUTH_SECRET?: string;
  RESEND_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  /** Sender for sign-in emails, e.g. "Coster Budget <login@coster.im>". */
  EMAIL_FROM?: string;
  LOCAL_DEV?: string;
}

export class ConfigError extends Error {}

const CODE_MINUTES = 10;

function emailBody(origin: string, email: string, otp: string) {
  const link = `${origin}/#/signin?email=${encodeURIComponent(email)}&code=${otp}`;
  const text = `Sign in to Coster Budget:\n${link}\n\nOr type this code: ${otp}\n\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for it, ignore this email.`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:0 auto;padding:24px;color:#111">
  <p style="font-size:16px">Sign in to <b>Coster Budget</b></p>
  <p><a href="${link}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;border-radius:7px;text-decoration:none;font-weight:600">Sign in</a></p>
  <p style="color:#555">Or type this code in the app:</p>
  <p style="font-family:ui-monospace,monospace;font-size:28px;letter-spacing:6px;margin:4px 0 16px">${otp}</p>
  <p style="color:#777;font-size:13px">It works for ${CODE_MINUTES} minutes. If you didn't ask for it, you can ignore this email.</p>
</div>`;
  return { link, text, html };
}

async function sendCode(env: Env, origin: string, email: string, otp: string) {
  const { link, text, html } = emailBody(origin, email, otp);
  if (env.LOCAL_DEV === '1' && !env.RESEND_API_KEY) {
    console.log(`[dev] sign-in code for ${email}: ${otp}  ·  ${link}`);
    return;
  }
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new ConfigError('Email sending is not configured');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [email], subject: `Your Coster Budget sign-in code: ${otp}`, text, html }),
  });
  if (!res.ok) throw new Error(`Resend refused the email (${res.status}): ${await res.text()}`);
}

export function createAuth(env: Env, request: Request) {
  const origin = new URL(request.url).origin;
  const dev = env.LOCAL_DEV === '1';
  const secret = env.BETTER_AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) throw new ConfigError('BETTER_AUTH_SECRET is missing or too short');
  if (!dev && !env.TURNSTILE_SECRET_KEY) throw new ConfigError('TURNSTILE_SECRET_KEY is not configured');

  return betterAuth({
    database: env.DB,
    secret,
    baseURL: origin,
    basePath: '/api/auth',
    trustedOrigins: [origin],
    telemetry: { enabled: false },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refreshed at most once a day
    },
    user: { deleteUser: { enabled: true } }, // the budget goes with it (vaults → user on delete cascade)
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 60,
      customRules: {
        '/email-otp/send-verification-otp': { window: 300, max: 5 },
        '/sign-in/email-otp': { window: 300, max: 10 },
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      useSecureCookies: !dev,
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: 3,
        storeOTP: 'hashed',
        disableSignUp: false,
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== 'sign-in') return; // only sign-in codes are used
          await sendCode(env, origin, email, otp);
        },
      }),
      ...(env.TURNSTILE_SECRET_KEY
        ? [captcha({
            provider: 'cloudflare-turnstile',
            secretKey: env.TURNSTILE_SECRET_KEY,
            endpoints: ['/email-otp/send-verification-otp'],
          })]
        : []),
    ],
  });
}
