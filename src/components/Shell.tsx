import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { href, type Route } from '../lib/router';
import { useStore } from '../lib/store';
import { PrivacyToggles } from '../lib/privacy';
import { backupDue, exportBackup, lastExport, snooze, useBackupTick } from '../lib/backup';
import { niceDate } from '../lib/cycle';
import { IS_DEMO, REPO_URL } from '../lib/env';
import { demoData } from '../lib/demoData';
import { haptic } from '../lib/haptics';

export function Fog() {
  return (
    <div className="fog" aria-hidden="true">
      <span className="f1" />
      <span className="f2" />
      <span className="f3" />
      <span className="vignette" />
    </div>
  );
}

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function SaveStatus() {
  const { savedAt, saveError, sync } = useStore();
  const now = useNow(30_000);
  if (saveError) return <span className="err">{saveError.toUpperCase()}</span>;
  if (sync.mode === 'signed-out') return <a className="err" href="/" onClick={(e) => { e.preventDefault(); window.location.reload(); }}>SIGNED OUT · SIGN IN</a>;
  if (sync.state === 'offline') return <span>OFFLINE · SAVED ON THIS DEVICE</span>;
  if (sync.state === 'error') return <span className="err">CLOUD SAVE FAILED · RETRYING</span>;
  if (sync.state === 'saving') return <span>SYNCING…</span>;
  const where = sync.mode === 'cloud' ? 'ENCRYPTED · SYNCED' : 'SAVED IN THIS BROWSER';
  if (!savedAt) return <span title={sync.user}>{where}</span>;
  const min = Math.floor((now - savedAt) / 60_000);
  return <span title={sync.user}>{where} {min < 1 ? 'JUST NOW' : `${min} MIN AGO`}</span>;
}

/** One-time message when another device's newer copy replaced an unsaved edit. */
function SyncNotice() {
  const { sync } = useStore();
  const [hidden, setHidden] = useState<string | undefined>();
  if (!sync.notice || hidden === sync.notice) return null;
  return (
    <div className="sync-notice" role="status">
      {sync.notice}
      <button type="button" className="link-btn" onClick={() => setHidden(sync.notice)}>OK</button>
    </div>
  );
}

/** `?clean` in the address hides the demo banner (used for the README screenshots). */
const cleanShot = () => new URLSearchParams(window.location.search).has('clean');

/** Public demo only: says what this is, and lets visitors start over. */
function DemoBanner() {
  const { dispatch } = useStore();
  if (!IS_DEMO || cleanShot()) return null;
  return (
    <div className="demo-banner" role="note">
      <span className="demo-pill">Demo</span>
      <p>A made-up household budget to click around in. Changes stay in this browser; nothing is sent anywhere.</p>
      <div className="row-inline">
        <button type="button" className="link-btn" onClick={() => {
          if (!window.confirm('Start the demo over with fresh sample data?')) return;
          haptic('success');
          dispatch({ type: 'replace', data: demoData() });
        }}>Reset demo</button>
        <a className="link-btn" href={REPO_URL} target="_blank" rel="noreferrer">Source on GitHub ↗</a>
      </div>
    </div>
  );
}

/** Calm reminder once this device hasn't exported a backup for 30 days. */
function BackupNudge() {
  const { data, sync } = useStore();
  useBackupTick();
  const { due, days } = backupDue(data);
  if (!due || IS_DEMO) return null;
  const last = lastExport();
  const why = sync.mode === 'cloud' ? 'If the passphrase is ever lost' : "If this browser's data is cleared";
  return (
    <div className="backup-nudge" role="status">
      <p>
        <b>Backup due.</b>{' '}
        {last ? `Your last export from this device was ${days} days ago (${niceDate(new Date(last))}).` : 'You haven’t exported a backup from this device yet.'}{' '}
        {why}, a backup is the only way back.
      </p>
      <div className="row-inline">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => exportBackup(data)}>Export JSON</button>
        <button type="button" className="link-btn" onClick={() => snooze(7)}>Remind me next week</button>
      </div>
    </div>
  );
}

const NAV: { route: Route; label: string }[] = [
  { route: 'budget', label: 'Budget' },
  { route: 'add', label: 'Quick add' },
  { route: 'review', label: 'Review' },
  { route: 'groceries', label: 'Groceries' },
  { route: 'settings', label: 'Settings' },
];

/** The sidebar element pages can portal content into (e.g. the Budget totals summary). */
const SidebarSlot = createContext<HTMLElement | null>(null);
export const useSidebarSlot = () => useContext(SidebarSlot);

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const { data } = useStore();
  const toReview = data.bank.txns.filter((t) => t.status === 'new').length;
  return (
    <SidebarSlot.Provider value={slot}>
      <Fog />
      <div className="shell">
        <aside className="sidebar">
          <a className="brand" href={href('budget')}>
            <span className="brand-mark">€</span>
            <span className="brand-name">Coster <i>Budget</i></span>
          </a>
          <nav className="nav" aria-label="Main">
            {NAV.map((n) => (
              <a key={n.route} href={href(n.route)} aria-current={route === n.route ? 'page' : undefined}>
                {n.label}
                {n.route === 'review' && toReview > 0 && <span className="nav-badge" aria-label={`${toReview} to review`}>{toReview}</span>}
              </a>
            ))}
          </nav>
          <PrivacyToggles />
          <div ref={setSlot} className="sidebar-slot" />
          <div className="sidebar-foot"><SaveStatus /></div>
        </aside>
        <main className="main"><DemoBanner /><SyncNotice /><BackupNudge />{children}</main>
      </div>
    </SidebarSlot.Provider>
  );
}
