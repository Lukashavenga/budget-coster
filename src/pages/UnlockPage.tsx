import { useEffect, useState } from 'react';
import { Fog } from '../components/Shell';
import { deleteAccount, useAuth, type User } from '../lib/auth';
import { deriveKey, rememberKey, unlockEnvelope, WrongPassphrase, type VaultKey } from '../lib/crypto';
import { downloadJSON } from '../lib/importExport';
import { normalizeData } from '../lib/migrate';
import { localBelongsTo, primeLocal, readLocalOnlyBudget } from '../lib/store';
import { pullRaw, readMeta, type RawVault } from '../lib/sync';
import { haptic } from '../lib/haptics';
import type { AppData } from '../lib/types';

/**
 * Opens the encrypted budget on this device. First time: choose a passphrase (and, for a budget from
 * before accounts or one made without an account, decide what to start from). Later: type it once;
 * "Remember on this device" keeps the key so it isn't asked again.
 */

const MIN = 10;

interface Props {
  user: User;
  /** Why we're here again, e.g. the passphrase was changed on another device. */
  reason?: string;
  onUnlocked: (vault: VaultKey) => void;
}

type Load = { kind: 'loading' } | { kind: 'error'; text: string } | { kind: 'ready'; vault: RawVault };

export function UnlockPage({ user, reason, onUnlocked }: Props) {
  const { signOut } = useAuth();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  const fetchVault = async () => {
    setLoad({ kind: 'loading' });
    const r = await pullRaw();
    if (r.kind === 'ok') setLoad({ kind: 'ready', vault: r.vault });
    else if (r.kind === 'signed-out') void signOut();
    else setLoad({ kind: 'error', text: r.kind === 'offline' ? "You're offline. Connect once to open your budget on this device." : "Couldn't reach the server. Try again in a moment." });
  };
  useEffect(() => { void fetchVault(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  return (
    <>
      <Fog />
      <main className="auth-page">
        <section className="glass auth-card">
          <div className="brand auth-brand">
            <span className="brand-mark">€</span>
            <span className="brand-name">Coster <i>Budget</i></span>
          </div>
          {load.kind === 'loading' && <p className="muted">Opening your budget…</p>}
          {load.kind === 'error' && (
            <div className="auth-form">
              <span className="notice err" role="alert">{load.text}</span>
              <button className="btn" onClick={() => void fetchVault()}>Try again</button>
            </div>
          )}
          {load.kind === 'ready' && (load.vault.envelope
            ? <Unlock user={user} vault={load.vault} reason={reason} onUnlocked={onUnlocked} />
            : <Create user={user} vault={load.vault} onUnlocked={onUnlocked} />)}
          <div className="auth-local">
            <span className="foot-note">Signed in as {user.email} · <button type="button" className="link-btn" onClick={() => void signOut()}>Sign out</button></span>
          </div>
        </section>
      </main>
    </>
  );
}

function Remember({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="auth-check">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      Remember on this device <span className="muted">(don't tick on a shared computer)</span>
    </label>
  );
}

/** An existing encrypted budget: type the passphrase. */
function Unlock({ user, vault, reason, onUnlocked }: { user: User; vault: RawVault; reason?: string; onUnlocked: (v: VaultKey) => void }) {
  const [pass, setPass] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const startOver = async () => {
    if (!window.confirm(`Delete the account ${user.email} and its encrypted budget? This can't be undone.`)) return;
    try {
      await deleteAccount();
      window.location.reload();
    } catch {
      setErr('Sign in again first (sign out, then back in), then try once more.');
    }
  };

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { vault: key, data } = await unlockEnvelope(pass, vault.envelope!);
      const meta = readMeta();
      // Keep edits made offline on this device if they sit on top of the cloud copy; otherwise take the cloud copy.
      const keepLocal = localBelongsTo(user.id) && meta.dirty && meta.version === vault.version;
      if (!keepLocal) primeLocal(user.id, normalizeData(data), vault.version, false);
      if (remember) await rememberKey(user.id, key);
      haptic('success');
      onUnlocked(key);
    } catch (e) {
      haptic('error');
      setErr(e instanceof WrongPassphrase ? "That passphrase doesn't open this budget." : 'Something went wrong opening the budget.');
      setBusy(false);
    }
  };

  return (
    <form className="auth-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <div className="head-stack">
        <h1>Unlock your budget</h1>
        <p className="muted">{reason ?? 'Your budget is encrypted. Type your passphrase to open it on this device.'}</p>
      </div>
      <label className="auth-label" htmlFor="unlock-pass">Passphrase</label>
      <input id="unlock-pass" className="field" type="password" autoComplete="current-password" autoFocus value={pass} onChange={(e) => setPass(e.target.value)} />
      <Remember on={remember} set={setRemember} />
      <button className="btn btn-primary" type="submit" disabled={busy || !pass}>{busy ? 'Unlocking…' : 'Unlock'}</button>
      {err && <span className="notice err" role="alert">{err}</span>}
      <span className="foot-note">
        Forgot it? Nobody can recover it, us included.{' '}
        <button type="button" className="link-btn" onClick={() => void startOver()}>Delete this account and start over</button>
        {' '}(you can import a backup file afterwards).
      </span>
    </form>
  );
}

/** No encrypted budget yet: pick what to start from, then choose a passphrase. */
function Create({ user, vault, onUnlocked }: { user: User; vault: RawVault; onUnlocked: (v: VaultKey) => void }) {
  const legacy = vault.legacy ? normalizeData(vault.legacy) : null;
  const [localOnly] = useState<AppData | null>(() => (legacy ? null : readLocalOnlyBudget()));
  const [source, setSource] = useState<'legacy' | 'local' | 'fresh'>(legacy ? 'legacy' : localOnly ? 'local' : 'fresh');
  const [backedUp, setBackedUp] = useState(false);
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const start = source === 'legacy' ? legacy : source === 'local' ? localOnly : null;
  const needsBackup = source === 'legacy' && !backedUp;

  const submit = async () => {
    if (pass.length < MIN) { setErr(`Use at least ${MIN} characters. A few unrelated words work well.`); haptic('error'); return; }
    if (pass !== again) { setErr("The two passphrases don't match."); haptic('error'); return; }
    setBusy(true);
    setErr(null);
    const key = await deriveKey(pass);
    // version 0 + dirty: the store uploads this (encrypted) as soon as it opens.
    primeLocal(user.id, start, 0, !!start);
    if (remember) await rememberKey(user.id, key);
    haptic('success');
    onUnlocked(key);
  };

  return (
    <form className="auth-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <div className="head-stack">
        <h1>Choose a passphrase</h1>
        <p className="muted">Your budget is encrypted on your device with it before it's saved. We never see it and <b>can't recover it</b>, so store it in a password manager.</p>
      </div>

      {legacy && (
        <div className="auth-box">
          <b>We found your budget from before accounts.</b>
          <span className="muted">It will be encrypted with your new passphrase and the unencrypted copy on the server deleted. Download a backup first.</span>
          <button type="button" className="btn btn-sm" onClick={() => { downloadJSON(legacy); setBackedUp(true); }}>{backedUp ? 'Backup downloaded ✓' : 'Download backup'}</button>
        </div>
      )}
      {localOnly && (
        <div className="auth-box" role="radiogroup" aria-label="Start from">
          <b>This browser has a budget made without an account.</b>
          <label className="auth-check"><input type="radio" checked={source === 'local'} onChange={() => setSource('local')} /> Use it for my account</label>
          <label className="auth-check"><input type="radio" checked={source === 'fresh'} onChange={() => setSource('fresh')} /> Start with the sample budget</label>
        </div>
      )}

      <label className="auth-label" htmlFor="new-pass">Passphrase</label>
      <input id="new-pass" className="field" type="password" autoComplete="new-password" autoFocus={!legacy} value={pass} onChange={(e) => setPass(e.target.value)} />
      <label className="auth-label" htmlFor="new-pass-2">Type it again</label>
      <input id="new-pass-2" className="field" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      <Remember on={remember} set={setRemember} />
      <button className="btn btn-primary" type="submit" disabled={busy || needsBackup || !pass || !again}>{busy ? 'Encrypting…' : 'Encrypt and open'}</button>
      {needsBackup && <span className="foot-note">Download the backup above to continue.</span>}
      {err && <span className="notice err" role="alert">{err}</span>}
    </form>
  );
}
