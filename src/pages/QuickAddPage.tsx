import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { newTxn, previousPlanKey, useStore } from '../lib/store';
import { computeMonth } from '../lib/calc';
import { addMonths, cycleProgress, dayStamp, monthKeyForDate, toISODate } from '../lib/cycle';
import { eur } from '../lib/format';
import { href } from '../lib/router';
import { haptic } from '../lib/haptics';
import { useShake } from '../lib/motion';
import { Fog } from '../components/Shell';
import { Counter } from '../components/Counter';
import { HistoryPeek, HistorySheet } from '../components/LineHistory';
import { lineHistory } from '../lib/history';
import { usePrivacy } from '../lib/privacy';
import type { Txn } from '../lib/types';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'];
const TOP = 5;
const MAX_DIGITS = 7; // €99.999,99

interface Result {
  txn: Txn;
  name: string;
  /** Plan − spent on the line after this spend. Negative = over plan. */
  lineLeft: number;
  hadPlan: boolean;
}

export function QuickAddPage() {
  const { data, dispatch } = useStore();
  const { hideOut } = usePrivacy();
  const today = new Date();
  const payday = data.settings.paydayDay;
  const month = monthKeyForDate(today, payday);
  const sourceKey = previousPlanKey(data, month);
  // If this cycle has no plan yet, quick add works off the latest plan and creates this month on save.
  const plan = data.months[month] ?? (sourceKey ? data.months[sourceKey] : undefined);
  const progress = cycleProgress(month, payday, today);

  const [digits, setDigits] = useState('');
  const [lineId, setLineId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  /** Brief celebratory / cautionary state on the save button and the day-to-day card. */
  const [mood, setMood] = useState<'done' | 'over' | null>(null);
  const moodTimer = useRef<ReturnType<typeof setTimeout>>();
  const { shake, shaking, bind: shakeBind } = useShake();

  useEffect(() => () => clearTimeout(moodTimer.current), []);

  const adults = data.settings.household?.adults ?? 1;
  const view = useMemo(() => (plan ? computeMonth(plan, data.txns.filter((t) => t.month === month), { adults }) : null), [plan, data.txns, month, adults]);

  const allLines = useMemo(() => plan?.groups.flatMap((g) => g.lines.map((l) => ({ ...l, group: g }))) ?? [], [plan]);

  const top = useMemo(() => {
    // Rank by recent habit (this and last period), so imported history doesn't crowd the chips.
    const since = addMonths(month, -1);
    const uses = new Map<string, number>();
    for (const t of data.txns) if (t.month >= since) uses.set(t.lineId, (uses.get(t.lineId) ?? 0) + 1);
    return [...allLines]
      .sort((a, b) =>
        (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) ||
        Number(b.group.dayToDay) - Number(a.group.dayToDay) ||
        b.plan - a.plan)
      .slice(0, TOP);
  }, [allLines, data.txns, month]);

  // Falls back to the top line if nothing is picked or the picked line was deleted.
  const selected = allLines.find((l) => l.id === lineId) ?? top[0];
  const chips = selected && !top.some((l) => l.id === selected.id) ? [...top, selected] : top;
  const history = useMemo(() => (selected ? lineHistory(data, selected.id, month) : null), [data, selected, month]);
  const closeHistory = useCallback(() => setHistoryOpen(false), []);
  const cents = parseInt(digits || '0', 10);
  const amountF = eur(cents / 100, { cents: true });

  const clearMood = () => {
    clearTimeout(moodTimer.current);
    setMood(null);
  };

  // Mirror of `digits` so key handling can decide (and buzz) outside a state updater,
  // which React may run twice.
  const digitsRef = useRef(digits);
  digitsRef.current = digits;

  const press = useCallback((k: string) => {
    clearMood();
    setResult(null);
    const d = digitsRef.current;
    const nextD = k === '⌫' ? d.slice(0, -1) : (d + k).replace(/^0+/, '');
    if ((k === '⌫' && !d) || nextD.length > MAX_DIGITS) {
      haptic('error');
      shake();
      return;
    }
    haptic('tap');
    digitsRef.current = nextD;
    setDigits(nextD);
  }, [shake]);

  const pick = (id: string) => {
    if (id !== selected?.id) haptic('select');
    setLineId(id);
    setResult(null);
    clearMood();
  };

  const save = useCallback(() => {
    if (!selected) return;
    if (!cents) {
      haptic('error');
      shake();
      return;
    }
    if (!data.months[month]) dispatch({ type: 'createMonth', month, from: sourceKey });
    const amount = cents / 100;
    const txn = newTxn(month, selected.id, amount, toISODate(new Date()));
    dispatch({ type: 'addTxn', txn });

    const lineView = view?.groups.flatMap((g) => g.lines).find((l) => l.id === selected.id);
    const lineLeft = (lineView ? lineView.left : selected.plan) - amount;
    const over = lineLeft < -0.005;
    haptic(over ? 'warning' : 'success');
    setResult({ txn, name: selected.name, lineLeft, hadPlan: selected.plan > 0 });
    setMood(over ? 'over' : 'done');
    clearTimeout(moodTimer.current);
    moodTimer.current = setTimeout(() => setMood(null), 1600);
    setDigits('');
  }, [cents, selected, data.months, month, sourceKey, dispatch, view, shake]);

  const undo = () => {
    if (!result) return;
    haptic('tap');
    dispatch({ type: 'deleteTxn', id: result.txn.id });
    setResult(null);
    clearMood();
  };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (e.metaKey || e.ctrlKey || e.altKey || el?.closest('input, textarea, select')) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('⌫');
      // Enter on a focused button or link activates that control instead of saving.
      else if (e.key === 'Enter' && !el?.closest('button, a')) save();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [press, save]);

  const perDay = view && progress ? Math.max(0, Math.floor(view.dayToDayLeft / progress.left)) : null;

  const saveLabel = (() => {
    if (!selected) return 'Pick a line';
    if (mood && result) {
      return mood === 'over' ? <>Added, {result.name} is over plan</> : <><span className="check">✓</span>Added to {result.name}</>;
    }
    return hideOut ? `Add to ${selected.name}` : `Add ${amountF} to ${selected.name}`;
  })();

  return (
    <>
      <Fog />
      <div className="quick page-enter">
        <div className="quick-head">
          <div className="head-stack tight">
            <span className="eyebrow small">
              {dayStamp(today)}{progress ? ` · DAY ${progress.day}/${progress.days}` : ''}
            </span>
            <h1>Quick <i>add</i></h1>
          </div>
          <a className="btn btn-sm" href={href('budget')}>Full budget</a>
        </div>

        {!plan || !view ? (
          <section className="glass empty">
            <h2>No budget yet</h2>
            <p>Set up your groups and lines on the full budget first.</p>
            <a className="btn btn-primary" href={href('budget')}>Open budget</a>
          </section>
        ) : (
          <>
            <div className={`glass quick-left${mood === 'done' ? ' glow-good' : mood === 'over' ? ' glow-bad' : ''}`}>
              <div className="head-stack">
                <span className="stat-label">Day-to-day left</span>
                <Counter
                  className="big amt-out"
                  value={Math.round(view.dayToDayLeft)}
                  style={{ color: view.dayToDayLeft < 0 ? 'var(--amber)' : undefined }}
                />
              </div>
              {perDay !== null && progress && (
                <div className="head-stack end">
                  <span className="per-day">
                    <Counter className="accent amt-out" value={perDay} />
                    <span className="muted"> / day</span>
                  </span>
                  <span className="stat-label">for {progress.left} {progress.left === 1 ? 'day' : 'days'}</span>
                </div>
              )}
            </div>

            <div className="amount" aria-live="polite">
              <span className="stat-label">Amount</span>
              <span {...shakeBind} className={shaking ? 'shake' : undefined}>
                <span key={digits} className={`v amt-out${cents ? ' pop' : ' zero'}`}>{amountF}</span>
              </span>
            </div>

            <div className="chips" role="group" aria-label="Line">
              {chips.map((l) => (
                <button key={l.id} type="button" className="chip" aria-pressed={l.id === selected?.id} onClick={() => pick(l.id)}>
                  {l.name}
                </button>
              ))}
              <button type="button" className="chip more" aria-expanded={showAll} onClick={() => { haptic('tap'); setShowAll((s) => !s); }}>
                {showAll ? 'Less' : 'More…'}
              </button>
            </div>

            {showAll && (
              <div className="glass all-lines">
                {plan.groups.filter((g) => g.lines.length).map((g) => (
                  <div key={g.id} className="grp">
                    <span className="grp-name">{g.name}</span>
                    <div className="chips">
                      {g.lines.map((l) => (
                        <button key={l.id} type="button" className="chip" aria-pressed={l.id === selected?.id} onClick={() => { pick(l.id); setShowAll(false); }}>
                          {l.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {history && selected && (
              <HistoryPeek
                points={history}
                name={selected.name}
                open={historyOpen}
                onToggle={() => { haptic('tap'); setHistoryOpen((o) => !o); }}
              />
            )}

            <div className="keypad">
              {KEYS.map((k) => (
                <button key={k} type="button" className="key" aria-label={k === '⌫' ? 'Delete digit' : k} onClick={() => press(k)}>{k}</button>
              ))}
            </div>

            {historyOpen && history && selected && (
              <HistorySheet points={history} name={selected.name} onClose={closeHistory} />
            )}

            <div aria-live="polite">
              {result && (
                <div key={result.txn.id} className={`feedback ${result.lineLeft < -0.005 ? 'bad' : 'good'}`}>
                  <span className="amt-out">
                    {result.lineLeft < -0.005
                      ? `${result.name} is ${eur(-result.lineLeft, { cents: true })} over plan`
                      : result.hadPlan
                        ? <><b>{eur(result.lineLeft, { cents: true })}</b> left in {result.name}</>
                        : `Added ${eur(result.txn.amount, { cents: true })} to ${result.name}`}
                  </span>
                  <button type="button" className="link-btn" onClick={undo}>Undo</button>
                </div>
              )}
            </div>

            <button
              type="button"
              className={`btn btn-primary save${mood ? ` ${mood}` : ''}`}
              disabled={!selected}
              aria-disabled={!cents}
              onClick={save}
            >
              {saveLabel}
            </button>
          </>
        )}
      </div>
    </>
  );
}
