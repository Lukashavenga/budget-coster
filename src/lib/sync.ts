import type { AppData } from './types';
import { normalizeData } from './migrate';
import { decrypt, encrypt, WrongPassphrase, type Envelope, type VaultKey } from './crypto';
import { storageKey } from './env';

/**
 * Talks to the data API (/api/data). Budgets are encrypted here before they leave the device and
 * decrypted after they arrive; the server only ever holds the envelope.
 */

export type SyncMode = 'checking' | 'local' | 'cloud' | 'signed-out';
export type SyncState = 'idle' | 'saving' | 'offline' | 'error';

export interface SyncMeta {
  /** Server version the local copy is based on (0 = never saved to the cloud). */
  version: number;
  /** Local changes not yet saved to the cloud. */
  dirty: boolean;
  /** Whose copy this is: an account's user id, or 'local' for "try it on this device". Missing on copies from before accounts. */
  owner?: string;
}

const META_KEY = storageKey('coster-budget:sync');

export function readMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) return { version: 0, dirty: false, ...JSON.parse(raw) };
  } catch { /* fall through */ }
  return { version: 0, dirty: false };
}

export function writeMeta(m: SyncMeta) {
  try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* storage full or blocked */ }
}

export function clearMeta() {
  try { localStorage.removeItem(META_KEY); } catch { /* blocked */ }
}

/** What GET /api/data returns, before decrypting. */
export interface RawVault {
  envelope: Envelope | null;
  version: number;
  user: string;
  /** Plaintext budget from before sign-up, offered once to its owner. */
  legacy?: unknown;
}

export type RawPull =
  | { kind: 'ok'; vault: RawVault }
  | { kind: 'signed-out' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

export async function pullRaw(): Promise<RawPull> {
  let res: Response;
  try {
    res = await fetch('/api/data', { headers: { Accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' });
  } catch {
    return { kind: 'offline' };
  }
  if (res.status === 401 || res.status === 403) return { kind: 'signed-out' };
  if (!res.ok || !(res.headers.get('Content-Type') ?? '').includes('application/json')) return { kind: 'error', message: `HTTP ${res.status}` };
  return { kind: 'ok', vault: (await res.json()) as RawVault };
}

export type Pull =
  | { kind: 'ok'; data: AppData | null; version: number; user: string }
  | { kind: 'locked' }
  | { kind: 'signed-out' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

async function open(vault: VaultKey, env: Envelope | null): Promise<AppData | null | 'locked'> {
  if (!env) return null;
  try {
    return normalizeData(await decrypt(vault, env));
  } catch (e) {
    if (e instanceof WrongPassphrase) return 'locked';
    throw e;
  }
}

export async function pull(vault: VaultKey): Promise<Pull> {
  const r = await pullRaw();
  if (r.kind !== 'ok') return r;
  const data = await open(vault, r.vault.envelope);
  if (data === 'locked') return { kind: 'locked' }; // passphrase changed on another device
  return { kind: 'ok', data, version: r.vault.version, user: r.vault.user };
}

export type Push =
  | { kind: 'ok'; version: number }
  | { kind: 'conflict'; data: AppData | null; version: number }
  | { kind: 'locked' }
  | { kind: 'signed-out' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

export async function push(data: AppData, baseVersion: number, vault: VaultKey): Promise<Push> {
  const envelope = await encrypt(vault, data);
  let res: Response;
  try {
    res = await fetch('/api/data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ envelope, baseVersion }),
    });
  } catch {
    return { kind: 'offline' };
  }
  if (res.status === 401 || res.status === 403) return { kind: 'signed-out' };
  const body = (await res.json().catch(() => ({}))) as { version?: number; envelope?: Envelope | null; error?: string };
  if (res.status === 409) {
    const newer = await open(vault, body.envelope ?? null);
    if (newer === 'locked') return { kind: 'locked' };
    return { kind: 'conflict', data: newer, version: body.version ?? 0 };
  }
  if (!res.ok || typeof body.version !== 'number') return { kind: 'error', message: body.error ?? `HTTP ${res.status}` };
  return { kind: 'ok', version: body.version };
}
