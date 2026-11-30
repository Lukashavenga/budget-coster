import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { MonthView } from '../lib/calc';
import type { MonthKey } from '../lib/types';
import { monthLabel, parseKey } from '../lib/cycle';
import { eur } from '../lib/format';
import { haptic } from '../lib/haptics';
import { Counter } from './Counter';
import { useSidebarSlot } from './Shell';
import { usePrivacy } from '../lib/privacy';

/** True once `ref` has scrolled fully above the viewport (scrolling back up hides it again). */
export function useScrolledPast(ref: RefObject<HTMLElement>, watch?: unknown) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      setPast(false);
      return;
    }
    const io = new IntersectionObserver(([e]) => setPast(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
    // `watch` changes when the observed element is swapped (e.g. a new month mounts).
  }, [ref, watch]);
  return past;
}

export interface MonthSummary {
  key: MonthKey;
  /** null = no plan for that month yet */
  plan: number | null;
  spent: number;
}

interface MonthListProps {
  months: MonthSummary[];
  selected: MonthKey;
  current: MonthKey;
  onPick: (key: MonthKey) => void;
}

/** Every budget period, newest first, grouped by year; the selected year starts open. */
function MonthList({ months, selected, current, onPick }: MonthListProps) {
  const { hideOut } = usePrivacy();
  const years = [...new Set(months.map((m) => parseKey(m.key).y))].sort((a, b) => b - a);
  const selectedYear = parseKey(selected).y;
  const [openYears, setOpenYears] = useState<Record<number, boolean>>({});
  const isOpen = (y: number) => openYears[y] ?? y === selectedYear;
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the selected month in view as you page through months.
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected]);

  return (
    <nav className="month-list" aria-label="Budget periods">
      <span className="ml-eyebrow">Periods</span>
      <div ref={listRef} className="ml-scroll">
        {years.map((y) => {
          const open = isOpen(y);
          const items = months.filter((m) => parseKey(m.key).y === y).sort((a, b) => b.key.localeCompare(a.key));
          const total = items.reduce((a, m) => a + m.spent, 0);
          return (
            <div key={y} className={`ml-year${open ? ' open' : ''}`}>
              <button
                type="button"
                className="ml-year-btn"
                aria-expanded={open}
                onClick={() => { haptic('tap'); setOpenYears((o) => ({ ...o, [y]: !open })); }}
              >
                <span className="caret" aria-hidden="true">▸</span>
                <span className="ml-year-label">{y}</span>
                <span className="ml-year-meta">{items.length} · <span className="amt-out">{eur(Math.round(total))}</span></span>
              </button>
              <div className={`collapse${open ? ' open' : ''}`}>
                <div className="collapse-inner">
                  <ul>
                    {items.map((m) => {
                      const over = m.plan !== null && m.spent > m.plan + 0.005;
                      const pctSpent = m.plan ? Math.min(100, (m.spent / m.plan) * 100) : 0;
                      const name = monthLabel(m.key).month;
                      return (
                        <li key={m.key}>
                          <button
                            type="button"
                            className={`ml-month${m.plan === null ? ' empty' : ''}`}
                            aria-current={m.key === selected ? 'true' : undefined}
                            onClick={() => onPick(m.key)}
                            title={m.plan === null ? `${name} ${y}: no plan yet` : hideOut ? `${name} ${y}` : `${name} ${y}: ${eur(m.spent)} spent of ${eur(m.plan)}`}
                          >
                            <span className="ml-name">{name}</span>
                            {m.key === current && <span className="ml-now">now</span>}
                            <span className={`ml-bar${over ? ' over' : ''}`} aria-hidden="true">
                              {m.plan !== null && <span style={{ width: `${pctSpent}%` }} />}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

interface TotalsProps {
  view: MonthView;
  title: string;
  dayLabel?: string;
  show: boolean;
}

/**
 * Compact totals, shown once the stat cards have scrolled away,
 * so the numbers stay in sight while working down the table.
 */
function TotalsCard({ view, title, dayLabel, show }: TotalsProps) {
  const over = view.unplanned < -0.005;
  const spentPct = view.plan ? Math.min(100, (view.actual / view.plan) * 100) : 0;

  return (
    <div className={`collapse st-wrap${show ? ' open' : ''}`}>
      <div className="collapse-inner">
        <section className={`glass sidebar-totals${show ? ' show' : ''}`} aria-label="Month totals" aria-hidden={!show}>
          <div className="st-head">
            <span className="st-title">{title}</span>
            {dayLabel && <span className="st-day">{dayLabel}</span>}
          </div>
          <dl>
            <div><dt>Income</dt><dd><Counter className="amt-in" value={view.income} /></dd></div>
            <div><dt>Planned</dt><dd><Counter className="amt-out" value={view.plan} /></dd></div>
            <div className={over ? 'bad' : ''}>
              <dt>{over ? 'Over salary' : 'Not planned'}</dt>
              <dd><Counter className="amt-mix" value={view.unplanned} tint="up-good" /></dd>
            </div>
            <div><dt>Spent</dt><dd><Counter className="amt-out" value={view.actual} /></dd></div>
          </dl>
          <div className="st-bar" role="img" aria-label={`${Math.round(spentPct)}% of plan spent`}>
            <div style={{ width: `${spentPct}%`, background: view.actual > view.plan + 0.005 ? 'var(--amber)' : 'var(--ink-2)' }} />
          </div>
          <div className={`st-left${view.left < -0.005 ? ' bad' : ''}`}>
            <span>Left to spend</span>
            <Counter className="st-big amt-out" value={view.left} tint="up-good" />
          </div>
          {view.dayToDayPlan > 0 && (
            <div className={`st-row${view.dayToDayLeft < -0.005 ? ' bad' : ''}`}>
              <span>Day-to-day left</span>
              <Counter className="amt-out" value={view.dayToDayLeft} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

interface SidebarBudgetProps extends MonthListProps {
  view: MonthView | null;
  title: string;
  dayLabel?: string;
  showTotals: boolean;
}

/** The Budget page's part of the sticky sidebar: the period list, plus totals once you scroll. */
export function SidebarBudget({ view, title, dayLabel, showTotals, ...list }: SidebarBudgetProps) {
  const slot = useSidebarSlot();
  if (!slot) return null;
  return createPortal(
    <>
      <MonthList {...list} />
      {view && <TotalsCard view={view} title={title} dayLabel={dayLabel} show={showTotals} />}
    </>,
    slot,
  );
}
