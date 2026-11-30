import { useState, type CSSProperties } from 'react';
import type { MonthKey } from '../lib/types';
import type { GroupView, MonthView } from '../lib/calc';
import { benchLabel } from '../lib/calc';
import { LINE_GUIDELINES } from '../lib/guidelines';
import type { Group } from '../lib/types';
import { useStore } from '../lib/store';
import { eur, parseAmount, pct, uid } from '../lib/format';
import { SWATCHES } from '../lib/seed';
import { haptic } from '../lib/haptics';
import { useShake } from '../lib/motion';
import { InlineAmount, InlineText } from './InlineEdit';
import { Counter } from './Counter';
import { GuidelinesHelp } from './SidePanels';
import { MoveLineMenu } from './MoveLineMenu';

interface Props {
  month: MonthKey;
  view: MonthView;
  open: Record<string, boolean>;
  setOpen: (id: string, open: boolean) => void;
}

/** e.g. Groceries → "food ~ €495" when the group holds the food lines. */
function lineGuidelineLabel(group: Group, adults: number): string {
  const ids = new Set(group.lines.map((l) => l.id));
  const g = LINE_GUIDELINES.find((x) => x.byAdults[adults] !== undefined && x.lines.some((id) => ids.has(id)));
  return g ? `${g.label.split(' ')[0].toLowerCase()} ~ €${Math.round(g.byAdults[adults])}` : '—';
}

const benchColor = (b: GroupView['bench']) => (b === 'bad' ? 'var(--amber)' : b === 'good' ? 'var(--accent)' : 'var(--muted)');
const leftColor = (n: number, base: string) => (n < -0.005 ? 'var(--amber)' : base);

/** Small piggy bank: marks a line as paid from savings. */
function PiggyIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.2 7.4C3.2 5.3 5.1 3.9 7.6 3.9c1 0 1.9.2 2.7.6l1.7-.9-.3 1.9c.5.5.8 1.1.9 1.7h.9v2h-1.1c-.3.6-.8 1.1-1.4 1.5v1.6H9.8v-1.1c-.7.2-1.5.2-2.3 0v1.1H6.2v-1.6C4.4 10 3.2 8.8 3.2 7.4Z" />
      <path d="M3.2 7.2c-.9 0-1.4-.5-1.4-1.2" />
      <circle cx="10.4" cy="6.6" r=".45" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Asks first, with a warning buzz so the decision feels weighty. */
function confirmDestructive(message: string) {
  haptic('warning');
  return window.confirm(message);
}

export function BudgetTable({ month, view, open, setOpen }: Props) {
  const { dispatch } = useStore();
  const [newGroup, setNewGroup] = useState('');
  const hasSavings = view.groups.some((g) => g.lines.some((l) => l.fromSavings));

  const addGroup = () => {
    const name = newGroup.trim();
    if (!name) return;
    const id = uid();
    dispatch({
      type: 'addGroup', month,
      group: { id, name, color: SWATCHES[view.groups.length % SWATCHES.length], dayToDay: false, lines: [] },
    });
    haptic('success');
    setOpen(id, true);
    setNewGroup('');
  };

  return (
    <section className="glass table-wrap" aria-label="Budget by group">
      <div className="table">
        <div className="row thead">
          <span>GROUP / LINE</span>
          <span className="r">PLAN</span>
          <span className="r">ACTUAL</span>
          <span className="r">LEFT</span>
          <span className="r">SALARY</span>
          <span className="r th-help">TYPICAL <GuidelinesHelp /></span>
        </div>

        <IncomeBlock month={month} view={view} open={!!open[INCOME_ID]} onToggle={() => { haptic('tap'); setOpen(INCOME_ID, !open[INCOME_ID]); }} />

        <div className="stagger">
          {view.groups.map((g, i) => (
            <GroupBlock
              key={g.group.id}
              index={i}
              month={month}
              g={g}
              income={view.ownIncome}
              adults={view.adults}
              open={!!open[g.group.id]}
              onToggle={() => { haptic('tap'); setOpen(g.group.id, !open[g.group.id]); }}
              groups={view.groups.map((x) => x.group)}
              onMoved={(id) => setOpen(id, true)}
            />
          ))}
        </div>

        {view.groups.length === 0 && (
          <div className="row empty-row">No groups yet. Add one below, e.g. Housing or Groceries.</div>
        )}

        <div className="row total">
          <span className="total-label">{hasSavings ? 'Total from salary' : 'Total'}</span>
          <Counter className="r amt-out" value={view.plan} />
          <Counter className="r amt-out" value={view.actual} />
          <Counter className="r amt-out" value={view.left} style={{ color: leftColor(view.left, 'inherit') }} />
          <span className="r amt-pct">{pct(view.plan, view.income)}</span>
          <span />
        </div>
        {hasSavings && (
          <div className="row total savings-total">
            <span className="total-label">Paid from savings</span>
            <Counter className="r amt-out" value={view.savingsPlan} />
            <Counter className="r amt-out" value={view.savingsActual} />
            <Counter className="r amt-out" value={view.savingsLeft} style={{ color: leftColor(view.savingsLeft, 'inherit') }} />
            <span className="r"><span className="savings-tag">savings</span></span>
            <span />
          </div>
        )}

        <form className="add-group" onSubmit={(e) => { e.preventDefault(); addGroup(); }}>
          <input className="field" aria-label="New group name" placeholder="New group, e.g. Kids" value={newGroup} onChange={(e) => setNewGroup(e.target.value)} />
          <button className="btn btn-sm" type="submit" disabled={!newGroup.trim()}>Add group</button>
          <a className="manage-link" href="#/settings">Rename, reorder or remove groups →</a>
        </form>
      </div>
    </section>
  );
}

/** Key used in the open/closed map for the income section. */
export const INCOME_ID = '__income';

/**
 * Income sources for the month: planned, received (from quick entries or bank imports) and still to come.
 * Sits above the spending groups; collapsed it is a single row.
 */
function IncomeBlock({ month, view, open, onToggle }: { month: MonthKey; view: MonthView; open: boolean; onToggle: () => void }) {
  const { dispatch } = useStore();
  const [name, setName] = useState('');
  const [amt, setAmt] = useState('');
  const [shown, setShown] = useState<string | null>(null);
  const { shake, shaking, bind: shakeBind } = useShake();
  const amount = parseAmount(amt);
  const toCome = view.income - view.incomeReceived;

  const add = () => {
    const ok = name.trim() !== '' && (amt.trim() === '' || (Number.isFinite(amount) && amount >= 0));
    if (!ok) { haptic('error'); shake(); return; }
    dispatch({ type: 'addIncomeSource', month, source: { id: 'inc-' + uid(), name: name.trim(), plan: amt.trim() ? Math.round(amount * 100) / 100 : 0 } });
    haptic('success');
    setName('');
    setAmt('');
  };

  return (
    <div id="income-block" className={`group income${open ? ' open' : ''}`}>
      <button type="button" className="row group-row" aria-expanded={open} onClick={onToggle}>
        <span className="group-name">
          <span className="caret" aria-hidden="true">▸</span>
          <span className="swatch income-swatch" />
          <b>Income</b>
          <span className="count">{view.incomeSources.length} {view.incomeSources.length === 1 ? 'source' : 'sources'}</span>
        </span>
        <Counter className="r plan amt-in" value={view.income} />
        <Counter className="r actual amt-in" value={view.incomeReceived} tint="up-good" />
        <Counter className="r amt-in" value={toCome} style={{ color: 'var(--ink-2)' }} />
        <span className="r">{view.income ? '100%' : '—'}</span>
        {/* Salary often lands a few cents off plan; within €1 it's in. */}
        <span className="bench muted">{toCome > 1 ? 'to come' : view.incomeReceived > 0.005 ? 'all in' : ''}</span>
      </button>
      <div className="bar-row">
        <div className="bar">
          <div style={{ width: `${view.income ? Math.min(100, (view.incomeReceived / view.income) * 100) : 0}%`, background: 'var(--accent-strong)' }} />
        </div>
      </div>

      <div className={`collapse${open ? ' open' : ''}`}>
        <div className="collapse-inner">
          <div className="lines">
            {view.incomeSources.map((src) => (
              <div key={src.id}>
                <div className="row line">
                  <span className="line-name">
                    {src.auto ? <span title="Worked out from the groups you share">{src.name}</span> : <InlineText value={src.name} label="Income source name" onSave={(v) => dispatch({ type: 'updateIncomeSource', month, id: src.id, patch: { name: v } })} />}
                    {!src.auto && <button
                      type="button"
                      className="ghost-x"
                      aria-label={`Delete ${src.name}`}
                      onClick={() => {
                        if (!src.txns.length || confirmDestructive(`Delete "${src.name}" and the ${src.txns.length} payment(s) recorded on it this month?`)) {
                          if (!src.txns.length) haptic('tap');
                          dispatch({ type: 'deleteIncomeSource', month, id: src.id });
                        }
                      }}
                    >×</button>}
                    {src.auto && <span className="auto-tag">auto</span>}
                  </span>
                  <span className="r amt-in">
                    {src.auto ? eur(src.plan) : (
                      <InlineAmount value={src.plan} label={`Planned ${src.name}`} onSave={(v) => dispatch({ type: 'updateIncomeSource', month, id: src.id, patch: { plan: v } })}>
                        {src.plan ? eur(src.plan) : '—'}
                      </InlineAmount>
                    )}
                  </span>
                  <span className="r amt-in">
                    {src.txns.length ? (
                      <button
                        type="button"
                        className="cell-btn actual-btn has"
                        aria-expanded={shown === src.id}
                        aria-label={`${src.txns.length} payments from ${src.name}, ${eur(src.received)}. Show`}
                        onClick={() => { haptic('tap'); setShown(shown === src.id ? null : src.id); }}
                      >{eur(src.received)}</button>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </span>
                  <span className="r amt-in" style={{ color: src.left < -0.005 ? 'var(--accent-strong)' : 'var(--muted)' }}>{eur(src.left)}</span>
                  <span className="r muted">{src.plan ? pct(src.plan, view.income) : ''}</span>
                  <span />
                </div>
                {shown === src.id && src.txns.length > 0 && (
                  <div className="txns">
                    {src.txns.map((t) => (
                      <div key={t.id} className="txn">
                        <span className="d">{t.date.slice(8)}/{t.date.slice(5, 7)}</span>
                        <span className="n">{t.note ?? ''}{t.bankId ? ' · bank' : ''}</span>
                        <span className="a amt-in">{eur(t.amount, { cents: true })}</span>
                        <button type="button" className="ghost-x" aria-label={`Delete payment of ${eur(t.amount, { cents: true })}`}
                          onClick={() => { haptic('warning'); dispatch({ type: 'deleteTxn', id: t.id }); }}>×</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <form {...shakeBind} className={`add-line${shaking ? ' shake' : ''}`} onSubmit={(e) => { e.preventDefault(); add(); }}>
              <input className="field" aria-label="New income source" placeholder="New source, e.g. Partner transfer" value={name} onChange={(e) => setName(e.target.value)} />
              <input className="field num" aria-label="Planned amount" placeholder="0,00" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} />
              <button className="btn btn-sm" type="submit">Add source</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

interface GroupProps {
  index: number;
  month: MonthKey;
  g: GroupView;
  income: number;
  adults: number;
  open: boolean;
  onToggle: () => void;
  /** Every group this month, for moving a line elsewhere. */
  groups: Group[];
  /** Called with the group a line was moved to, so it can be opened. */
  onMoved: (groupId: string) => void;
}

function GroupBlock({ index, month, g, income, adults, open, onToggle, groups, onMoved }: GroupProps) {
  const { dispatch } = useStore();
  const [name, setName] = useState('');
  const [amt, setAmt] = useState('');
  const [shownTxns, setShownTxns] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const { shake, shaking, bind: shakeBind } = useShake();
  const { group } = g;
  const amount = parseAmount(amt);
  const canAdd = name.trim() !== '' && (amt.trim() === '' || (Number.isFinite(amount) && amount >= 0));

  const addLine = () => {
    if (!canAdd) {
      haptic('error');
      shake();
      return;
    }
    const id = uid();
    dispatch({ type: 'addLine', month, groupId: group.id, line: { id, name: name.trim(), plan: amt.trim() ? Math.round(amount * 100) / 100 : 0 } });
    haptic('success');
    setJustAdded(id);
    setName('');
    setAmt('');
  };

  const over = g.actual > g.plan + 0.005;
  /** This month only: next month's copy keeps the flag, earlier months stay as they were. */
  const toggleSavings = (l: GroupView['lines'][number]) => {
    haptic('select');
    dispatch({ type: 'updateLine', month, lineId: l.id, patch: { fromSavings: l.fromSavings ? undefined : true } });
  };
  const allSavings = g.lines.length > 0 && g.lines.every((l) => l.fromSavings);

  return (
    <div className={`group${open ? ' open' : ''}`} style={{ '--i': index } as CSSProperties}>
      <button type="button" className="row group-row" aria-expanded={open} onClick={onToggle}>
        <span className="group-name">
          <span className="caret" aria-hidden="true">▸</span>
          <span className="swatch" style={{ background: group.color, boxShadow: `0 0 12px ${group.color}55` }} />
          <b>{group.name}</b>
          <span className="count">{g.lines.length} {g.lines.length === 1 ? 'line' : 'lines'}{g.split < 1 ? ` · shared, yours ${Math.round(g.split * 100)}%` : ''}</span>
        </span>
        <Counter className="r plan amt-out" value={g.plan} />
        <Counter className="r actual amt-out" value={g.actual} />
        <Counter className="r amt-out" value={g.left} style={{ color: leftColor(g.left, 'var(--ink-2)') }} />
        <span className="r">{allSavings ? <span className="savings-tag" title="Paid from savings, not from this month's salary">savings</span> : <span className="amt-pct">{pct(g.yours, income)}</span>}</span>
        <span className="bench" style={{ color: benchColor(g.bench) }}>{allSavings ? '' : group.benchmark && group.benchmark.kind !== 'note' ? benchLabel(group.benchmark, adults) : lineGuidelineLabel(group, adults)}</span>
      </button>
      <div className="bar-row">
        <div className="bar">
          <div style={{ width: `${Math.min(100, g.plan ? (g.actual / g.plan) * 100 : g.actual ? 100 : 0)}%`, background: over ? 'var(--amber)' : 'var(--ink-2)' }} />
        </div>
      </div>

      <div className={`collapse${open ? ' open' : ''}`}>
        <div className="collapse-inner">
          <div className="lines">
            {g.lines.map((l) => (
              <div key={l.id}>
                <div className={`row line${justAdded === l.id ? ' saved-flash' : ''}${l.fromSavings ? ' from-savings' : ''}`}>
                  <span className="line-name">
                    <InlineText value={l.name} label="Line name" onSave={(v) => dispatch({ type: 'updateLine', month, lineId: l.id, patch: { name: v } })} />
                    <button
                      type="button"
                      className="savings-btn"
                      aria-pressed={l.fromSavings}
                      aria-label={`${l.name}: paid from savings`}
                      title={l.fromSavings ? 'Paid from savings. Click to pay from salary' : 'Pay from savings instead of salary'}
                      onClick={() => toggleSavings(l)}
                    ><PiggyIcon /></button>
                    <button
                      type="button"
                      className="ghost-x"
                      aria-label={`Delete ${l.name}`}
                      onClick={() => {
                        if (!l.txns.length || confirmDestructive(`Delete “${l.name}” and its ${l.txns.length} recorded spend(s) this month?`)) {
                          if (!l.txns.length) haptic('tap');
                          dispatch({ type: 'deleteLine', month, lineId: l.id });
                        }
                      }}
                    >×</button>
                    <MoveLineMenu
                      lineName={l.name}
                      currentGroupId={group.id}
                      groups={groups}
                      onMove={(to) => {
                        haptic('success');
                        dispatch({ type: 'moveLineFrom', from: month, lineId: l.id, toGroupId: to });
                        onMoved(to);
                      }}
                    />
                  </span>
                  <span className="r amt-out">
                    <InlineAmount value={l.plan} label={`Plan for ${l.name}`} onSave={(v) => dispatch({ type: 'updateLine', month, lineId: l.id, patch: { plan: v } })}>
                      {l.plan ? eur(l.plan) : '—'}
                    </InlineAmount>
                  </span>
                  <span className="r amt-out">
                    {l.txns.length ? (
                      <button
                        type="button"
                        className="cell-btn actual-btn has"
                        aria-expanded={shownTxns === l.id}
                        aria-label={`${l.txns.length} spends on ${l.name}, ${eur(l.actual)}. Show`}
                        onClick={() => { haptic('tap'); setShownTxns(shownTxns === l.id ? null : l.id); }}
                      >{eur(l.actual)}</button>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </span>
                  <span className="r amt-out" style={{ color: leftColor(l.left, 'var(--muted)') }}>{eur(l.left)}</span>
                  <span className="r muted">{l.fromSavings ? <span className="savings-tag">savings</span> : l.plan ? <span className="amt-pct">{pct(l.plan, income)}</span> : ''}</span>
                  <span />
                </div>
                {shownTxns === l.id && l.txns.length > 0 && (
                  <div className="txns">
                    {l.txns.map((t) => (
                      <div key={t.id} className="txn">
                        <span className="d">{t.date.slice(8)}/{t.date.slice(5, 7)}</span>
                        <span className="n">{t.note ?? ''}</span>
                        <span className="a amt-out">{eur(t.amount, { cents: true })}</span>
                        <button
                          type="button"
                          className="ghost-x"
                          aria-label={`Delete spend of ${eur(t.amount, { cents: true })}`}
                          onClick={() => { haptic('warning'); dispatch({ type: 'deleteTxn', id: t.id }); }}
                        >×</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            <form {...shakeBind} className={`add-line${shaking ? ' shake' : ''}`} onSubmit={(e) => { e.preventDefault(); addLine(); }}>
              <input className="field" aria-label={`New line in ${group.name}`} placeholder="New line, e.g. Christmas dinner" value={name} onChange={(e) => setName(e.target.value)} />
              <input className="field num" aria-label="New line amount" placeholder="0,00" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} />
              <button className="btn btn-sm" type="submit">Add line</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
