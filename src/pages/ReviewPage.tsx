import { useMemo, useRef, useState } from 'react';
import { previousPlanKey, useStore } from '../lib/store';
import { monthKeyForDate, monthLabel } from '../lib/cycle';
import { eur, uid } from '../lib/format';
import { SWATCHES } from '../lib/seed';
import { haptic } from '../lib/haptics';
import { parseBankFile } from '../lib/bankParse';
import { acceptItem, detectNoise, detectTransfers, planForMonth, suggest, type Suggestion } from '../lib/bankMatch';
import type { BankTxn, MonthKey } from '../lib/types';
import { LinePicker, type NewTarget } from '../components/LinePicker';

type Tab = 'new' | 'matched' | 'other';

const WHY: Record<NonNullable<Suggestion['why']>, string> = {
  learned: 'learned',
  merchant: 'known shop',
  name: 'name match',
  salary: 'salary',
  amount: 'matches plan',
  refund: 'refund',
};

const shortAccount = (a: string) => (/^[A-Z]{2}\d{2}/.test(a) ? `…${a.slice(-4)}` : a.replace(/^Revolut /, 'Rev '));

export function ReviewPage() {
  const { data, dispatch } = useStore();
  const [tab, setTab] = useState<Tab>('new');
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ text: string; err?: boolean } | null>(null);
  const [ownDraft, setOwnDraft] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const payday = data.settings.paydayDay;

  const rows = data.bank.txns;
  const fresh = useMemo(() => rows.filter((r) => r.status === 'new'), [rows]);
  const suggestions = useMemo(() => {
    const m = new Map<string, Suggestion>();
    for (const r of fresh) m.set(r.id, suggest(data, r));
    return m;
  }, [data, fresh]);

  /**
   * Adds a new line (or group + line) to the row's period and every later one, so the next import
   * can learn it. It starts at €0 planned and shows as unplanned spending until you budget it.
   */
  const createFor = (r: BankTxn, t: NewTarget): string | null => {
    const name = t.name.trim();
    const groupName = t.groupName.trim();
    if (!name || (!t.groupId && !groupName)) { haptic('error'); return null; }
    const month = monthKeyForDate(new Date(r.date), payday);
    if (!data.months[month]) dispatch({ type: 'createMonth', month, from: previousPlanKey(data, month) });
    const line = { id: uid(), name, plan: 0 };
    if (t.groupId) {
      dispatch({ type: 'addLineFrom', from: month, groupId: t.groupId, line });
    } else {
      const count = planForMonth(data, month)?.groups.length ?? 0;
      dispatch({
        type: 'addGroupFrom', from: month,
        group: { id: uid(), name: groupName, color: SWATCHES[count % SWATCHES.length], dayToDay: false, lines: [line] },
      });
    }
    haptic('success');
    return line.id;
  };

  const targetOf = (r: BankTxn) => picked[r.id] ?? suggestions.get(r.id)?.target ?? '';
  const ready = fresh.filter((r) => targetOf(r));
  const accounts = [...new Set(rows.map((r) => r.account))];

  // Lookup for showing where matched rows went.
  const lineName = (id?: string) => {
    if (!id) return '';
    for (const p of Object.values(data.months)) {
      const s = p.incomeSources.find((x) => x.id === id);
      if (s) return s.name;
      for (const g of p.groups) {
        const l = g.lines.find((x) => x.id === id);
        if (l) return l.name;
      }
    }
    return '';
  };
  const txnById = useMemo(() => new Map(data.txns.map((t) => [t.id, t])), [data.txns]);

  const onFiles = async (files: FileList) => {
    const parts: string[] = [];
    let all: BankTxn[] = [];
    try {
      for (const f of Array.from(files)) {
        const res = await parseBankFile(f);
        if (res.bank === 'csv' && res.allIn && !window.confirm(
          `Every row in ${f.name} is money in. Some banks keep the sign in a separate column, so the payments may be read as income. Import anyway?`,
        )) { parts.push(`${f.name}: not imported`); continue; }
        const known = new Set(data.bank.txns.map((t) => t.id));
        const added = res.rows.filter((r) => !known.has(r.id));
        all = all.concat(added);
        const skipped = res.skipped.map((s) => `${s.count} ${s.reason}`).join(', ');
        parts.push(`${f.name}: ${added.length} new${res.rows.length - added.length ? `, ${res.rows.length - added.length} already imported` : ''}${skipped ? ` (skipped ${skipped})` : ''}${res.bank === 'ing' ? ' · read as an ING export' : ''}`);
      }
    } catch (e) {
      haptic('error');
      setNotice({ text: e instanceof Error ? e.message : 'Could not read that file.', err: true });
      return;
    }
    dispatch({ type: 'bankAdd', txns: all });
    const transfers = detectTransfers([...data.bank.txns, ...all], data.bank.ownAccounts);
    if (transfers.length) dispatch({ type: 'bankStatus', ids: transfers, status: 'transfer' });
    const isTransfer = new Set(transfers);
    const noise = detectNoise(all.filter((r) => !isTransfer.has(r.id)));
    if (noise.length) dispatch({ type: 'bankStatus', ids: noise, status: 'ignored' });
    const newTransfers = transfers.filter((id) => all.some((r) => r.id === id)).length;
    haptic(all.length ? 'success' : 'tap');
    setTab('new');
    setNotice({
      text: parts.join(' · ')
        + (newTransfers ? ` · ${newTransfers} moves between your own accounts and pockets set aside` : '')
        + (noise.length ? ` · ${noise.length} cent-sized rows ignored` : ''),
    });
  };

  const accept = (list: BankTxn[]) => {
    const taken = new Set<string>();
    const items = list.map((r) => acceptItem(data, r, targetOf(r), taken));
    if (!items.length) return;
    dispatch({ type: 'bankAccept', items });
    haptic('success');
    const linked = items.filter((i) => i.linkTxnId).length;
    setNotice({ text: `${items.length} confirmed${linked ? `, ${linked} matched to entries you'd already logged` : ''}.` });
  };

  const visible = rows
    .filter((r) => (tab === 'new' ? r.status === 'new' : tab === 'matched' ? r.status === 'matched' : r.status === 'transfer' || r.status === 'ignored'))
    .sort((a, b) => b.date.localeCompare(a.date) || a.payee.localeCompare(b.payee));
  const byMonth = new Map<MonthKey, BankTxn[]>();
  for (const r of visible) {
    const k = monthKeyForDate(new Date(r.date), payday);
    byMonth.set(k, [...(byMonth.get(k) ?? []), r]);
  }

  const counts = {
    new: fresh.length,
    matched: rows.filter((r) => r.status === 'matched').length,
    other: rows.filter((r) => r.status === 'transfer' || r.status === 'ignored').length,
  };

  return (
    <div className="review">
      <div className="page-head">
        <div className="head-stack">
          <span className="eyebrow">{counts.new} to review · {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}</span>
          <h1 className="page-title">Review</h1>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => fileRef.current?.click()}>Import bank export…</button>
          <input ref={fileRef} type="file" accept=".csv,.txt,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.pdf,application/pdf" multiple hidden onChange={(e) => { if (e.target.files?.length) onFiles(e.target.files); e.target.value = ''; }} />
          {tab === 'new' && ready.length > 0 && (
            <button className="btn btn-primary" onClick={() => accept(ready)}>Confirm {ready.length} suggested</button>
          )}
        </div>
      </div>

      {notice && <p className={`notice${notice.err ? ' err' : ''}`} role="status">{notice.text}</p>}

      <div className="seg" role="tablist" aria-label="Bank transactions">
        {([['new', 'To review'], ['matched', 'Done'], ['other', 'Transfers & ignored']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className="seg-btn" onClick={() => { haptic('select'); setTab(k); }}>
            {label} <span className="seg-n">{counts[k]}</span>
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <section className="glass empty">
          <h2>Bring in your bank</h2>
          <p>
            In the Revolut app, open <i>Statement</i>, pick a month and choose <i>Excel/CSV</i>, then import the file here.
            bunq and ING CSV exports work too.
            You can choose several months at once. Moves between your pockets and accounts are set aside automatically,
            each payment gets a suggested line, and anything you already logged by hand is matched rather than counted twice.
          </p>
          <button className="btn btn-primary" onClick={() => fileRef.current?.click()}>Import bank export…</button>
        </section>
      ) : visible.length === 0 ? (
        <p className="muted review-empty">{tab === 'new' ? 'All caught up.' : 'Nothing here yet.'}</p>
      ) : (
        [...byMonth].map(([k, list]) => {
          const out = list.filter((r) => r.amount < 0).reduce((a, r) => a - r.amount, 0);
          const inn = list.filter((r) => r.amount > 0).reduce((a, r) => a + r.amount, 0);
          return (
            <section key={k} className="glass review-month">
              <div className="rm-head">
                <h2>{monthLabel(k).month} <i>{monthLabel(k).year}</i></h2>
                <span className="mono muted">{list.length} · <span className="in amt-in">+{eur(Math.round(inn))}</span> · <span className="amt-out">−{eur(Math.round(out))}</span></span>
              </div>
              <ul className="rm-list">
                {list.map((r) => {
                  const sug = suggestions.get(r.id);
                  const target = targetOf(r);
                  const txn = r.txnId ? txnById.get(r.txnId) : undefined;
                  return (
                    <li key={r.id} className={`rm-row ${r.status}`}>
                      <span className="rm-date mono">{r.date.slice(8)}/{r.date.slice(5, 7)}</span>
                      <span className="rm-payee">
                        <b>{r.payee}</b>
                        <span className="rm-desc">{r.description && r.description !== r.payee ? r.description : ''}</span>
                      </span>
                      <span className="rm-acct mono" title={r.account}>{shortAccount(r.account)}</span>
                      <span className="rm-target">
                        {r.status === 'new' ? (
                          <>
                            <LinePicker
                              plan={planForMonth(data, monthKeyForDate(new Date(r.date), payday))}
                              value={target}
                              incoming={r.amount > 0}
                              suggestion={sug?.target && sug.why ? { id: sug.target, hint: WHY[sug.why] } : undefined}
                              label={`Budget line for ${r.payee}`}
                              onPick={(id) => setPicked((p) => ({ ...p, [r.id]: id }))}
                              onCreate={(t) => createFor(r, t)}
                            />
                            {!picked[r.id] && sug?.why && <span className="rm-why">{WHY[sug.why]}</span>}
                          </>
                        ) : r.status === 'matched' ? (
                          <span className="rm-done">
                            {lineName(txn?.lineId) || 'Removed line'}
                            <span className="rm-why">{r.link === 'linked' ? 'matched your entry' : 'added from bank'}</span>
                          </span>
                        ) : (
                          <span className="rm-done muted">{r.status === 'transfer' ? 'Between your accounts' : 'Ignored'}</span>
                        )}
                      </span>
                      <span className={`rm-amt mono ${r.amount > 0 ? 'in amt-in' : 'amt-out'}`}>{r.amount > 0 ? '+' : '−'}{eur(Math.abs(r.amount), { cents: true })}</span>
                      <span className="rm-actions">
                        {r.status === 'new' ? (
                          <>
                            <button type="button" className="gs-icon ok" aria-label={`Confirm ${r.payee}`} disabled={!target} onClick={() => accept([r])}>✓</button>
                            <button type="button" className="gs-icon" title="Move between my accounts" aria-label={`Mark ${r.payee} as a transfer`}
                              onClick={() => { haptic('tap'); dispatch({ type: 'bankStatus', ids: [r.id], status: 'transfer' }); }}>⇄</button>
                            <button type="button" className="gs-icon danger" title="Ignore" aria-label={`Ignore ${r.payee}`}
                              onClick={() => { haptic('tap'); dispatch({ type: 'bankStatus', ids: [r.id], status: 'ignored' }); }}>×</button>
                          </>
                        ) : r.status === 'matched' ? (
                          <button type="button" className="link-btn" onClick={() => { haptic('tap'); dispatch({ type: 'bankUndo', bankId: r.id }); }}>Undo</button>
                        ) : (
                          <button type="button" className="link-btn" onClick={() => { haptic('tap'); dispatch({ type: 'bankStatus', ids: [r.id], status: 'new' }); }}>Review</button>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}

      {rows.length > 0 && (
        <details className="glass review-setup">
          <summary>Accounts &amp; learned payees</summary>
          <div className="rs-body">
            <div>
              <h3>Your accounts</h3>
              <p className="ip-muted">Money between these is a transfer, not spending. Imported accounts count automatically. Add others, like a joint account's IBAN.</p>
              <ul className="chips-list">
                {accounts.map((a) => <li key={a} className="chip-static">{a}</li>)}
                {data.bank.ownAccounts.map((a) => (
                  <li key={a} className="chip-static">
                    {a}
                    <button type="button" className="ghost-x" aria-label={`Remove ${a}`} onClick={() => dispatch({ type: 'bankOwnAccounts', accounts: data.bank.ownAccounts.filter((x) => x !== a) })}>×</button>
                  </li>
                ))}
              </ul>
              <form className="row-inline" onSubmit={(e) => {
                e.preventDefault();
                const v = ownDraft.replace(/\s+/g, '').toUpperCase();
                if (!v) return;
                dispatch({ type: 'bankOwnAccounts', accounts: [...new Set([...data.bank.ownAccounts, v])] });
                const t = detectTransfers(data.bank.txns, [...data.bank.ownAccounts, v]);
                if (t.length) dispatch({ type: 'bankStatus', ids: t, status: 'transfer' });
                setOwnDraft('');
                haptic('success');
              }}>
                <input className="field" placeholder="IBAN, e.g. NL00 BUNQ 0123 4567 89" value={ownDraft} onChange={(e) => setOwnDraft(e.target.value)} aria-label="Add one of your accounts" />
                <button className="btn btn-sm" type="submit">Add</button>
              </form>
            </div>
            <div>
              <h3>Learned payees <span className="muted">({Object.keys(data.bank.rules).length})</span></h3>
              <p className="ip-muted">Every line you confirm teaches the next import. Forget one to stop it being suggested.</p>
              <ul className="rules">
                {Object.entries(data.bank.rules).sort().map(([k, v]) => (
                  <li key={k}>
                    <span>{k}</span>
                    <span className="muted">→ {lineName(v) || v}</span>
                    <button type="button" className="ghost-x" aria-label={`Forget ${k}`} onClick={() => dispatch({ type: 'bankForgetRule', key: k })}>×</button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}

