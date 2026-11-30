import { AuthError, currentUser, type CurrentUser, type Env } from '../_auth';
import { ConfigError } from '../_betterAuth';

/**
 * GET  /api/data → { envelope, version, user, legacy? }   (envelope is null until the first save)
 * PUT  /api/data   { envelope, baseVersion }            → { version }
 *
 * The budget arrives already encrypted on the person's device; this API only stores the envelope
 * and can't read it. Saves are optimistic: a PUT only lands if `baseVersion` is still the stored
 * version. If another device saved in between, the reply is 409 with the newer envelope.
 *
 * `legacy`: a plaintext budget from before sign-up existed (table `budgets`, keyed by email). It is
 * handed to its owner once, when they have no encrypted budget yet, and deleted on their first save.
 */

const MAX_BYTES = 1_900_000; // D1 rows top out around 2 MB

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

async function withUser(request: Request, env: Env, fn: (user: CurrentUser) => Promise<Response>) {
  try {
    return await fn(await currentUser(request, env));
  } catch (e) {
    if (e instanceof AuthError) return json({ error: 'unauthorized', detail: e.message }, 401);
    if (e instanceof ConfigError) { console.error(e); return json({ error: 'not_configured' }, 503); }
    console.error(e);
    return json({ error: 'server' }, 500);
  }
}

async function current(env: Env, userId: string) {
  const row = await env.DB.prepare('SELECT envelope, version FROM vaults WHERE user_id = ?').bind(userId).first<{ envelope: string; version: number }>();
  return row ? { envelope: JSON.parse(row.envelope), version: row.version } : { envelope: null, version: 0 };
}

const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const b64Bytes = (s: unknown) => (typeof s === 'string' && B64.test(s) ? Math.floor((s.length * 3) / 4) - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0) : -1);

/** Shape check only: the server can't (and shouldn't) look inside. */
function validEnvelope(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const v = e as { v?: unknown; kdf?: { name?: unknown; hash?: unknown; iter?: unknown; salt?: unknown }; iv?: unknown; ct?: unknown };
  const k = v.kdf;
  return v.v === 1
    && !!k && k.name === 'PBKDF2' && k.hash === 'SHA-256'
    && Number.isInteger(k.iter) && (k.iter as number) >= 100_000 && (k.iter as number) <= 10_000_000
    && b64Bytes(k.salt) >= 16 && b64Bytes(k.salt) <= 64
    && b64Bytes(v.iv) === 12
    && b64Bytes(v.ct) > 16;
}

export const onRequestGet: PagesFunction<Env> = ({ request, env }) =>
  withUser(request, env, async (user) => {
    const vault = await current(env, user.id);
    let legacy: unknown;
    if (!vault.envelope && user.emailVerified) {
      const row = await env.DB.prepare('SELECT data FROM budgets WHERE owner = ?').bind(user.email).first<{ data: string }>();
      if (row) legacy = JSON.parse(row.data);
    }
    return json({ ...vault, user: user.email, ...(legacy ? { legacy } : {}) });
  });

export const onRequestPut: PagesFunction<Env> = ({ request, env }) =>
  withUser(request, env, async (user) => {
    const text = await request.text();
    if (text.length > MAX_BYTES) return json({ error: 'too_large' }, 413);
    let body: { envelope?: unknown; baseVersion?: unknown };
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: 'bad_json' }, 400);
    }
    const base = Number(body.baseVersion);
    if (!validEnvelope(body.envelope) || !Number.isInteger(base) || base < 0) return json({ error: 'bad_request' }, 400);
    const payload = JSON.stringify(body.envelope);

    let changes: number;
    if (base === 0) {
      const [ins] = await env.DB.batch([
        env.DB.prepare('INSERT INTO vaults (user_id, envelope, version) VALUES (?, ?, 1) ON CONFLICT(user_id) DO NOTHING').bind(user.id, payload),
        // Once the encrypted copy exists, the plaintext one from before sign-up goes.
        env.DB.prepare('DELETE FROM budgets WHERE owner = ? AND EXISTS (SELECT 1 FROM vaults WHERE user_id = ?)').bind(user.email, user.id),
      ]);
      changes = ins.meta.changes;
    } else {
      const res = await env.DB.prepare(
        "UPDATE vaults SET envelope = ?, version = version + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ? AND version = ?",
      ).bind(payload, user.id, base).run();
      changes = res.meta.changes;
    }

    if (!changes) return json({ error: 'conflict', ...(await current(env, user.id)) }, 409);
    return json({ version: base + 1 });
  });
