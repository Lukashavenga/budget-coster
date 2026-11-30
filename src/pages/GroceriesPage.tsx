import { useMemo, useState, type FormEvent } from 'react';
import { useStore } from '../lib/store';
import { computeMonth } from '../lib/calc';
import { cycleProgress, cycleRange, monthKeyForDate, monthLabel, niceDate } from '../lib/cycle';
import { amountInput, eur, parseAmount, uid } from '../lib/format';
import { href } from '../lib/router';
import { haptic } from '../lib/haptics';
import type { GroceryItem, Group } from '../lib/types';

/** Average weeks in a month (52 / 12), used for the monthly equivalent. */
const WEEKS_PER_MONTH = 52 / 12;
const round2 = (n: number) => Math.round(n * 100) / 100;
const itemWeekly = (i: GroceryItem) => i.qty * i.price * i.perWeek;

/**
 * Reads a pasted list, one item per line: `name; qty; unit price; times per week`.
 * Tabs work too (pasting from a spreadsheet), and decimals can use a comma or a dot.
 * Qty and times per week default to 1. Lines without a valid price are reported back, not added.
 */
export function parseGroceryList(text: string): { items: GroceryItem[]; skipped: string[] } {
  const items: GroceryItem[] = [];
  const skipped: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\t|;/).map((p) => p.trim());
    const name = parts[0];
    const num = (s: string | undefined, fallback: number) => {
      if (s === undefined || s === '') return fallback;
      const n = parseAmount(s.replace(/€/g, ''));
      return Number.isFinite(n) && n >= 0 ? n : NaN;
    };
    const qty = num(parts[1], 1);
    const price = num(parts[2], NaN);
    const perWeek = num(parts[3], 1);
    if (!name || !Number.isFinite(qty) || !Number.isFinite(price) || !Number.isFinite(perWeek)) {
      skipped.push(line);
      continue;
    }
    items.push({ id: uid(), name, qty, price, perWeek });
  }
  return { items, skipped };
}

/** The group that holds groceries: id 'groceries', else a name containing "grocer", else the first day-to-day group. */
function defaultGroup(groups: Group[]): Group | undefined {
  return groups.find((g) => g.id === 'groceries') ?? groups.find((g) => /grocer/i.test(g.name)) ?? groups.find((g) => g.dayToDay) ?? groups[0];
}

/** Number input that commits each valid value as you type (keeps your text while it isn't a number yet). */
function NumField({ value, onChange, label, step }: { value: number; onChange: (n: number) => void; label: string; step?: boolean }) {
  return (
    <input
      className={`field num${step ? '' : ' amt-out'}`}
      inputMode="decimal"
      aria-label={label}
      defaultValue={step ? String(value).replace('.', ',') : amountInput(value)}
      onChange={(e) => {
        const n = parseAmount(e.target.value);
        if (Number.isFinite(n) && n >= 0) onChange(n);
      }}
      onFocus={(e) => e.target.select()}
    />
  );
}

export function GroceriesPage() {
  const { data, dispatch } = useStore();
  const sb = data.sandbox.groceries;
  const payday = data.settings.paydayDay;
  const month = monthKeyForDate(new Date(), payday);
  const plan = data.months[month];
  const { start, end, days } = cycleRange(month, payday);
  const progress = cycleProgress(month, payday);
  const { month: mName, year } = monthLabel(month);
  const adults = data.settings.household?.adults ?? 1;

  const txns = useMemo(() => data.txns.filter((t) => t.month === month), [data.txns, month]);
  const view = useMemo(() => (plan ? computeMonth(plan, txns, { adults }) : null), [plan, txns, adults]);

  const allLines = useMemo(() => view?.groups.flatMap((g) => g.lines.map((l) => ({ ...l, group: g.group }))) ?? [], [view]);
  const fallbackGroup = plan ? defaultGroup(plan.groups) : undefined;
  const compareIds = (sb.compareLineIds ?? fallbackGroup?.lines.map((l) => l.id) ?? []).filter((id) => allLines.some((l) => l.id === id));
  const compared = allLines.filter((l) => compareIds.includes(l.id));
  const shownGroup = compared[0]?.group ?? fallbackGroup;
  const target = compared.find((l) => l.id === sb.targetLineId) ?? compared[0];

  const weekly = sb.items.reduce((a, i) => a + itemWeekly(i), 0);
  const monthly = round2(weekly * WEEKS_PER_MONTH);
  const thisCycle = round2((weekly * days) / 7);
  const planned = compared.reduce((a, l) => a + l.plan, 0);
  const spent = compared.reduce((a, l) => a + l.actual, 0);
  // What the estimate says you'd have spent by today, to compare with what you actually spent.
  const estSoFar = progress ? round2((weekly * progress.day) / 7) : null;

  const setItems = (items: GroceryItem[]) => dispatch({ type: 'grocerySandbox', patch: { items } });
  const updateItem = (id: string, patch: Partial<GroceryItem>) => setItems(sb.items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const removeItem = (id: string) => { haptic('select'); setItems(sb.items.filter((i) => i.id !== id)); };

  const [draft, setDraft] = useState({ name: '', qty: '1', price: '', perWeek: '1' });
  const [msg, setMsg] = useState<string | null>(null);
  const addItem = (e: FormEvent) => {
    e.preventDefault();
    const qty = parseAmount(draft.qty);
    const price = parseAmount(draft.price);
    const perWeek = parseAmount(draft.perWeek);
    if (!draft.name.trim() || !Number.isFinite(price)) return;
    setItems([...sb.items, {
      id: uid(), name: draft.name.trim(),
      qty: Number.isFinite(qty) && qty >= 0 ? qty : 1,
      price: Math.max(0, price),
      perWeek: Number.isFinite(perWeek) && perWeek >= 0 ? perWeek : 1,
    }]);
    haptic('success');
    setDraft({ name: '', qty: '1', price: '', perWeek: '1' });
    document.getElementById('gs-new-name')?.focus();
  };

  const [paste, setPaste] = useState('');
  const [pasteMsg, setPasteMsg] = useState<string | null>(null);
  const importList = (replace: boolean) => {
    const { items, skipped } = parseGroceryList(paste);
    if (!items.length) { haptic('error'); setPasteMsg('Nothing to add. Use one item per line: name; qty; unit price; times per week.'); return; }
    if (replace && sb.items.length && !window.confirm(`Replace your ${sb.items.length} current item${sb.items.length === 1 ? '' : 's'} with ${items.length} from the list?`)) return;
    setItems(replace ? items : [...sb.items, ...items]);
    haptic('success');
    setPaste('');
    setPasteMsg(`${replace ? 'Replaced the list with' : 'Added'} ${items.length} item${items.length === 1 ? '' : 's'}.${skipped.length ? ` Skipped ${skipped.length} line${skipped.length === 1 ? '' : 's'} without a valid price: ${skipped.slice(0, 3).join(' · ')}${skipped.length > 3 ? ' …' : ''}` : ''}`);
  };

  const pickGroup = (groupId: string) => {
    const g = plan?.groups.find((x) => x.id === groupId);
    if (!g) return;
    dispatch({ type: 'grocerySandbox', patch: { compareLineIds: g.lines.map((l) => l.id), targetLineId: g.lines[0]?.id } });
  };
  const toggleLine = (id: string, on: boolean) => {
    const next = on ? [...compareIds, id] : compareIds.filter((x) => x !== id);
    dispatch({ type: 'grocerySandbox', patch: { compareLineIds: next, ...(target?.id === id && !on ? { targetLineId: undefined } : {}) } });
  };

  const applyPlan = () => {
    if (!target) return;
    if (!window.confirm(`Set the planned amount of "${target.name}" for ${mName} ${year} from ${eur(target.plan)} to ${eur(monthly)}? Other lines and months stay as they are.`)) return;
    dispatch({ type: 'updateLine', month, lineId: target.id, patch: { plan: monthly } });
    haptic('success');
    setMsg(`${target.name} is now planned at ${eur(monthly)} for ${mName}.`);
  };

  const diff = (a: number, b: number) => {
    const d = round2(a - b);
    if (Math.abs(d) < 0.005) return <span className="muted">same</span>;
    return <span className={d > 0 ? 'amber-t' : 'green-t'}>{d > 0 ? '+' : '−'}{eur(Math.abs(d))}</span>;
  };

  return (
    <div className="groceries">
      <div className="page-head">
        <div className="head-stack">
          <span className="eyebrow">Sandbox · changes here don't touch your budget</span>
          <div className="month-title"><h1>Groceries <i>week</i></h1></div>
        </div>
        <span className="eyebrow small">{mName} {year} · {niceDate(start)} – {niceDate(end)} · {days} days</span>
      </div>

      <div className="stats">
        <div className="glass stat">
          <span className="stat-label">Per week</span>
          <span className="stat-value amt-out">{eur(round2(weekly))}</span>
          <span className="stat-label">{sb.items.length} item{sb.items.length === 1 ? '' : 's'}</span>
        </div>
        <div className="glass stat">
          <span className="stat-label">Per month</span>
          <span className="stat-value amt-out">{eur(monthly)}</span>
          <span className="stat-label">× {WEEKS_PER_MONTH.toFixed(2).replace('.', ',')} weeks</span>
        </div>
        <div className="glass stat">
          <span className="stat-label">This cycle</span>
          <span className="stat-value amt-out">{eur(thisCycle)}</span>
          <span className="stat-label">{days} days ÷ 7</span>
        </div>
      </div>

      <div className="split">
        <section className="glass table-wrap gs-items" aria-label="Weekly shopping list">
          <div className="gs-table">
            <div className="gs-row thead">
              <span>ITEM</span><span className="r">QTY</span><span className="r">UNIT PRICE</span><span className="r">× / WEEK</span><span className="r">WEEKLY</span><span />
            </div>
            {sb.items.length === 0 && <div className="empty-row">No items yet. Add what you buy in a normal week below.</div>}
            {sb.items.map((i) => (
              <div className="gs-row line" key={i.id}>
                <input className="field" aria-label="Item name" defaultValue={i.name}
                  onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== i.name) updateItem(i.id, { name }); }} />
                <NumField label={`${i.name} quantity`} value={i.qty} step onChange={(qty) => updateItem(i.id, { qty })} />
                <NumField label={`${i.name} unit price`} value={i.price} onChange={(price) => updateItem(i.id, { price })} />
                <NumField label={`${i.name} times per week`} value={i.perWeek} step onChange={(perWeek) => updateItem(i.id, { perWeek })} />
                <span className="r amt-out">{eur(round2(itemWeekly(i)), { cents: true })}</span>
                <button type="button" className="ghost-x" aria-label={`Remove ${i.name}`} onClick={() => removeItem(i.id)}>×</button>
              </div>
            ))}
            <form className="gs-row gs-add" onSubmit={addItem}>
              <input id="gs-new-name" className="field" placeholder="Add item, e.g. Oats 1kg" value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              <input className="field num" inputMode="decimal" aria-label="Quantity" value={draft.qty}
                onChange={(e) => setDraft({ ...draft, qty: e.target.value })} />
              <input className="field num amt-out" inputMode="decimal" aria-label="Unit price" placeholder="€" value={draft.price}
                onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
              <input className="field num" inputMode="decimal" aria-label="Times per week" value={draft.perWeek}
                onChange={(e) => setDraft({ ...draft, perWeek: e.target.value })} />
              <button type="submit" className="btn btn-sm" disabled={!draft.name.trim() || !Number.isFinite(parseAmount(draft.price))}>Add</button>
              <span />
            </form>
            <div className="gs-row total">
              <span>Weekly total</span><span /><span /><span /><span className="r amt-out">{eur(round2(weekly), { cents: true })}</span><span />
            </div>
          </div>
          <p className="foot-note gs-foot">Weekly = quantity × unit price × times per week. Use 0,5 for every other week.</p>
          <details className="gs-paste">
            <summary>Paste a list</summary>
            <p className="foot-note">One item per line: <code>name; qty; unit price; times per week</code>. Tabs from a spreadsheet work too, and lines starting with # are ignored.</p>
            <textarea className="field" rows={8} aria-label="Grocery list to paste" placeholder={'Chicken breast 800 g; 1; 9,49; 3,25\nBananas per kg; 1; 2,29; 1,3'}
              value={paste} onChange={(e) => setPaste(e.target.value)} />
            <div className="gs-paste-actions">
              <button type="button" className="btn btn-sm" disabled={!paste.trim()} onClick={() => importList(false)}>Add to list</button>
              <button type="button" className="btn btn-sm" disabled={!paste.trim()} onClick={() => importList(true)}>Replace list</button>
            </div>
            {pasteMsg && <span className="notice" role="status">{pasteMsg}</span>}
          </details>
        </section>

        <aside className="side">
          <section className="glass panel">
            <h2>Against your budget</h2>
            {!plan || !view ? (
              <p className="muted">{mName} has no budget yet. <a href={href('budget')}>Open the budget</a> to start it.</p>
            ) : (
              <>
                <div className="gs-pick">
                  <label className="eyebrow small" htmlFor="gs-group">Compare with</label>
                  <select id="gs-group" className="field" value={shownGroup?.id ?? ''} onChange={(e) => pickGroup(e.target.value)}>
                    {plan.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </div>
                <div className="gs-lines">
                  {shownGroup && view.groups.find((g) => g.group.id === shownGroup.id)?.lines.map((l) => (
                    <label key={l.id} className="gs-line">
                      <input type="checkbox" checked={compareIds.includes(l.id)} onChange={(e) => toggleLine(l.id, e.target.checked)} />
                      <span className="nm">{l.name}</span>
                      <span className="v amt-out">{eur(l.plan)}</span>
                      <span className="v muted amt-out">{eur(l.actual)}</span>
                    </label>
                  ))}
                </div>
                <dl className="gs-compare amt-out">
                  <div><dt>Your estimate / month</dt><dd>{eur(monthly)}</dd></div>
                  <div><dt>Planned ({compared.length} line{compared.length === 1 ? '' : 's'})</dt><dd>{eur(planned)} · {diff(monthly, planned)}</dd></div>
                  <div><dt>Spent so far</dt><dd>{eur(spent)}</dd></div>
                  {estSoFar !== null && progress && (
                    <div><dt>Estimate by day {progress.day} of {progress.days}</dt><dd>{eur(estSoFar)} · {diff(spent, estSoFar)}</dd></div>
                  )}
                </dl>
                <p className="foot-note">
                  Spent counts reconciled bank rows and quick adds on the ticked lines. Green under the estimate, amber over.
                </p>
                {compared.length > 0 && (
                  <div className="gs-apply">
                    {compared.length > 1 && (
                      <select className="field" aria-label="Line to plan" value={target?.id}
                        onChange={(e) => dispatch({ type: 'grocerySandbox', patch: { targetLineId: e.target.value } })}>
                        {compared.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                      </select>
                    )}
                    <button type="button" className="btn btn-primary" disabled={!target || !sb.items.length || round2(target.plan) === monthly} onClick={applyPlan}>
                      Use as plan for {target?.name ?? 'Groceries'}
                    </button>
                    <span className="foot-note">Sets {mName}'s plan for that line to <span className="amt-out">{eur(monthly)}</span>. Only when you press it.</span>
                  </div>
                )}
                {msg && <span className="notice" role="status">{msg}</span>}
              </>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
