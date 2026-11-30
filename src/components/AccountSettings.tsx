import { useState } from 'react';
import { useAccount } from '../lib/account';
import { deleteAccount, isLocalOnly, setLocalOnly, useAuth } from '../lib/auth';
import { decrypt, deriveKey, encrypt } from '../lib/crypto';
import { haptic } from '../lib/haptics';
import { IS_DEMO, REPO_URL } from '../lib/env';

const MIN = 10;

/** Settings → Account: who's signed in, passphrase, sign out, delete. Without an account: an invitation to make one. */
export function AccountSettings() {
  const account = useAccount();
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);

  if (!account && IS_DEMO) {
    return (
      <section className="glass setting">
        <h2>Account</h2>
        <p>
          This is the public demo: a made-up budget kept in this browser only, with no sign-in. The real app signs in with
          an emailed code and syncs your budget between devices, encrypted on the device with your passphrase so the server
          can never read it.
        </p>
        <div className="row-inline">
          <a className="btn" href={REPO_URL} target="_blank" rel="noreferrer">How it works on GitHub ↗</a>
        </div>
      </section>
    );
  }

  if (!account) {
    return (
      <section className="glass setting">
        <h2>Account</h2>
        <p>
          {isLocalOnly()
            ? 'You are using Coster Budget without an account: your budget lives in this browser only. Create an account to use it on your other devices; you can bring this budget along.'
            : 'Running without the cloud API, so everything stays in this browser.'}
        </p>
        {isLocalOnly() && (
          <div className="row-inline">
            <button className="btn btn-primary" onClick={() => { setLocalOnly(false); window.location.reload(); }}>Sign in or create an account</button>
          </div>
        )}
      </section>
    );
  }

  const change = async () => {
    setMsg(null);
    if (next.length < MIN) { setMsg({ text: `Use at least ${MIN} characters.`, err: true }); haptic('error'); return; }
    if (next !== again) { setMsg({ text: "The new passphrases don't match.", err: true }); haptic('error'); return; }
    setBusy(true);
    try {
      // Prove the current passphrase: a key derived from it must open something sealed with the key in use.
      const check = await deriveKey(cur, account.vault.salt, account.vault.iter);
      await decrypt(check, await encrypt(account.vault, 'ok'));
    } catch {
      setBusy(false);
      haptic('error');
      setMsg({ text: "Your current passphrase isn't right.", err: true });
      return;
    }
    await account.replaceKey(await deriveKey(next), remember);
    setBusy(false);
    setOpen(false);
    setCur(''); setNext(''); setAgain('');
    haptic('success');
    setMsg({ text: 'Passphrase changed. Your other devices will ask for the new one.' });
  };

  const remove = async () => {
    const typed = window.prompt(`This deletes the account ${account.user.email} and its budget for good. Export a backup first if you want one.\n\nType DELETE to confirm.`);
    if (typed !== 'DELETE') return;
    try {
      await deleteAccount();
      window.location.hash = '';
      window.location.reload();
    } catch {
      haptic('error');
      setMsg({ text: 'For safety, deleting needs a sign-in from the last day. Sign out, sign back in, then try again.', err: true });
    }
  };

  return (
    <section className="glass setting">
      <h2>Account</h2>
      <p>Signed in as <b>{account.user.email}</b>. Your budget is encrypted on this device with your passphrase before it's saved; the server can't read it.</p>
      <div className="row-inline">
        <button className="btn" onClick={() => { setOpen((o) => !o); setMsg(null); }} aria-expanded={open}>Change passphrase</button>
        <button className="btn" onClick={() => void signOut()}>Sign out</button>
        <button className="btn btn-danger" onClick={() => void remove()}>Delete account…</button>
      </div>
      {open && (
        <form className="pass-form" onSubmit={(e) => { e.preventDefault(); void change(); }}>
          <input className="field" type="password" autoComplete="current-password" aria-label="Current passphrase" placeholder="Current passphrase" value={cur} onChange={(e) => setCur(e.target.value)} />
          <input className="field" type="password" autoComplete="new-password" aria-label="New passphrase" placeholder="New passphrase" value={next} onChange={(e) => setNext(e.target.value)} />
          <input className="field" type="password" autoComplete="new-password" aria-label="New passphrase again" placeholder="New passphrase again" value={again} onChange={(e) => setAgain(e.target.value)} />
          <label className="auth-check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember on this device</label>
          <button className="btn btn-primary btn-sm" type="submit" disabled={busy || !cur || !next || !again}>{busy ? 'Changing…' : 'Change passphrase'}</button>
        </form>
      )}
      <p className="foot-note">Signing out removes the budget and key from this browser. Nobody can recover a forgotten passphrase, so keep an exported backup somewhere safe.</p>
      {msg && <span className={`notice${msg.err ? ' err' : ''}`} role="status">{msg.text}</span>}
    </section>
  );
}
