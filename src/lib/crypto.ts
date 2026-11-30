/**
 * End-to-end encryption of the budget, in the browser only (WebCrypto).
 *
 * passphrase ──PBKDF2-SHA256 (600k, random salt)──▶ AES-GCM-256 key (never exportable)
 * budget JSON ──gzip──▶ AES-GCM (fresh 12-byte IV per save) ──▶ envelope { v, kdf, iv, ct }
 *
 * The server stores the envelope and can't read it. Losing the passphrase loses the cloud copy;
 * a downloaded backup still works. The salt and iteration count travel with the envelope so any
 * device can derive the same key from the same passphrase.
 */

export const KDF_ITER = 600_000;

export interface Envelope {
  v: 1;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iter: number; salt: string };
  iv: string;
  ct: string;
}

/** A derived key plus the salt/iterations it was derived with. */
export interface VaultKey {
  key: CryptoKey;
  salt: string;
  iter: number;
}

export class WrongPassphrase extends Error {
  constructor() { super('That passphrase does not open this budget'); }
}

const b64 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string): Bytes => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

type Bytes = Uint8Array<ArrayBuffer>;

async function pipe(bytes: Bytes, stream: CompressionStream | DecompressionStream): Promise<Bytes> {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function deriveKey(passphrase: string, salt?: string, iter = KDF_ITER): Promise<VaultKey> {
  const saltB64 = salt ?? b64(crypto.getRandomValues(new Uint8Array(16)));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: iter },
    base,
    { name: 'AES-GCM', length: 256 },
    false, // not exportable: it can be used, never read out
    ['encrypt', 'decrypt'],
  );
  return { key, salt: saltB64, iter };
}

/** Derives the key that matches an existing envelope, and proves it by opening it. */
export async function unlockEnvelope(passphrase: string, env: Envelope): Promise<{ vault: VaultKey; data: unknown }> {
  const vault = await deriveKey(passphrase, env.kdf.salt, env.kdf.iter);
  return { vault, data: await decrypt(vault, env) };
}

export async function encrypt(vault: VaultKey, data: unknown): Promise<Envelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const packed = await pipe(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream('gzip'));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault.key, packed));
  return { v: 1, kdf: { name: 'PBKDF2', hash: 'SHA-256', iter: vault.iter, salt: vault.salt }, iv: b64(iv), ct: b64(ct) };
}

/** Throws WrongPassphrase when the key doesn't fit (other passphrase, or the passphrase was changed elsewhere). */
export async function decrypt(vault: VaultKey, env: Envelope): Promise<unknown> {
  if (env.kdf.salt !== vault.salt || env.kdf.iter !== vault.iter) throw new WrongPassphrase();
  let packed: Bytes;
  try {
    packed = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, vault.key, unb64(env.ct)));
  } catch {
    throw new WrongPassphrase();
  }
  return JSON.parse(new TextDecoder().decode(await pipe(packed, new DecompressionStream('gzip'))));
}

/* ---------- "Remember on this device": the non-exportable key kept in IndexedDB ---------- */

const DB_NAME = 'coster-budget-keys';
const STORE = 'keys';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  try {
    const db = await openDb();
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    }).finally(() => db.close());
  } catch {
    return undefined; // private mode / blocked storage: just don't remember
  }
}

export const rememberKey = (userId: string, vault: VaultKey) => tx('readwrite', (s) => s.put(vault, userId));
export const recallKey = (userId: string) => tx<VaultKey>('readonly', (s) => s.get(userId));
export const forgetKeys = () => tx('readwrite', (s) => s.clear());
