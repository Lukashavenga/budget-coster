import { useRef, useState } from 'react';
import { sampleData, useStore } from '../lib/store';
import { cycleRange, monthKeyForDate, monthLabel, niceDate } from '../lib/cycle';
import { parseImport } from '../lib/importExport';
import { blankData } from '../lib/seed';
import { haptic, hapticsSupported, setHapticsEnabled } from '../lib/haptics';
import { GroupsSettings } from '../components/GroupsSettings';
import { AccountSettings } from '../components/AccountSettings';
import { useAccount } from '../lib/account';
import { backupDue, exportBackup, lastExport, useBackupTick } from '../lib/backup';

export function SettingsPage() {
  const { data, dispatch } = useStore();
  const account = useAccount();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const payday = data.settings.paydayDay;
  const household = data.settings.household ?? { adults: 1 };
  const month = monthKeyForDate(new Date(), payday);
  const { start, end } = cycleRange(month, payday);
  useBackupTick();
  const lastBackup = lastExport();
  const backup = backupDue(data);

  const onImport = async (file: File) => {
    try {
      const imported = parseImport(await file.text());
      const keys = Object.keys(imported.months).sort();
      const fresh = keys.filter((k) => !data.months[k]);
      const kept = keys.length - fresh.length;
      if (!fresh.length) {
        setMsg({ text: `Nothing to add: you already have all ${keys.length} month(s) in that file.`, err: true });
        return;
      }
      const span = (k: string) => { const m = monthLabel(k); return `${m.month.slice(0, 3)} ${m.year}`; };
      const range = fresh.length === 1 ? span(fresh[0]) : `${span(fresh[0])} – ${span(fresh[fresh.length - 1])}`;
      const spends = imported.txns.filter((t) => fresh.includes(t.month)).length; // spending and income payments
      if (!window.confirm(`Add ${fresh.length} month(s) (${range}) with ${spends} recorded transaction(s)?${kept ? ` ${kept} month(s) you already have are left as they are.` : ''}`)) return;
      dispatch({ type: 'merge', data: imported });
      haptic('success');
      setMsg({ text: `Added ${range}: ${fresh.length} month(s), ${spends} transaction(s).${kept ? ` Kept your ${kept} existing month(s).` : ''}` });
    } catch (e) {
      haptic('error');
      setMsg({ text: e instanceof Error ? e.message : 'Could not read that file.', err: true });
    }
  };

  const reset = (kind: 'blank' | 'sample') => {
    const label = kind === 'blank' ? 'Delete all months and spending and start blank?' : 'Replace everything with the sample budget?';
    if (!window.confirm(`${label} Export first if you want a copy.`)) return;
    dispatch({ type: 'replace', data: kind === 'blank' ? blankData(payday) : sampleData() });
    setMsg({ text: kind === 'blank' ? 'Started blank.' : 'Loaded the sample budget.' });
  };

  return (
    <div className="settings">
      <h1>Settings</h1>

      <AccountSettings />

      <section className="glass setting">
        <h2>Household</h2>
        <p>Guidelines are sized to the people the budget feeds. With two adults, each group in Groups can be shared, and your partner's share becomes an income source their transfers are matched to.</p>
        <div className="row-inline">
          <label className="check" htmlFor="adults">Adults</label>
          <select id="adults" className="field" value={household.adults}
            onChange={(e) => { haptic('select'); dispatch({ type: 'household', adults: Number(e.target.value), partner: household.partner }); }}>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          {household.adults > 1 && (
            <>
              <label className="check" htmlFor="partner">Partner</label>
              <input id="partner" className="field" placeholder="Name, e.g. Sam" defaultValue={household.partner ?? ''}
                onBlur={(e) => { if ((e.target.value.trim() || undefined) !== household.partner) dispatch({ type: 'household', adults: household.adults, partner: e.target.value }); }} />
            </>
          )}
        </div>
      </section>

      <section className="glass setting" id="groups">
        <h2>Groups</h2>
        <GroupsSettings />
      </section>

      <section className="glass setting">
        <h2>Payday</h2>
        <p>Each budget month runs from payday to the day before the next one, and is named after the month it ends in.</p>
        <div className="row-inline">
          <label className="check" htmlFor="payday">Salary arrives on day</label>
          <select
            id="payday"
            className="field"
            value={payday}
            onChange={(e) => dispatch({ type: 'settings', patch: { paydayDay: Number(e.target.value) } })}
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <span className="muted">This month: {niceDate(start)} – {niceDate(end)}</span>
        </div>
      </section>

      <section className="glass setting">
        <h2>Haptics</h2>
        <p>
          Light taps on the keypad, a confirming pulse when a spend is saved, and a firmer double buzz when it puts a line over plan.
          {hapticsSupported ? '' : ' This device has no vibration support, so you will only see the on-screen feedback here.'}
        </p>
        <label className="check">
          <input
            type="checkbox"
            className="toggle"
            role="switch"
            checked={data.settings.haptics !== false}
            onChange={(e) => {
              const on = e.target.checked;
              dispatch({ type: 'settings', patch: { haptics: on } });
              if (on) {
                setHapticsEnabled(true);
                haptic('success');
              }
            }}
          />
          Haptic feedback
        </label>
      </section>

      <section className="glass setting">
        <h2>Your data</h2>
        <p>{account ? 'Your budget syncs, encrypted, between your devices. Export an unencrypted copy as a backup you control.' : 'Everything is saved in this browser only. Export a copy to back it up or move it to another device.'} Importing adds months you don't have yet and never overwrites a month you already have. It also reads exports from the old budget app.</p>
        <div className="row-inline">
          <button className="btn" onClick={() => exportBackup(data)}>Export JSON</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import JSON…</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
              e.target.value = '';
            }}
          />
        </div>
        <span className={`backup-last mono${backup.due ? ' due' : ''}`}>
          {lastBackup
            ? `Last backup on this device: ${niceDate(new Date(lastBackup))} · ${backup.days ? `${backup.days} day${backup.days === 1 ? '' : 's'} ago` : 'today'}`
            : 'No backup from this device yet'}
          {' · the file isn’t encrypted'}
        </span>
        {msg && <span className={`notice${msg.err ? ' err' : ''}`} role="status">{msg.text}</span>}
      </section>

      <section className="glass setting">
        <h2>Start over</h2>
        <div className="row-inline">
          <button className="btn btn-danger" onClick={() => reset('blank')}>Start blank</button>
          <button className="btn" onClick={() => reset('sample')}>Load sample budget</button>
        </div>
      </section>
    </div>
  );
}
