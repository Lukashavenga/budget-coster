import { useEffect } from 'react';
import type { PeriodPoint } from '../lib/history';
import { historyAverages } from '../lib/history';
import { monthLabel } from '../lib/cycle';
import { eur } from '../lib/format';

const isOver = (p: PeriodPoint) => p.plan !== null && p.spent > p.plan + 0.005;

function shortMonth(key: string, currentYear: number) {
  const { month, year } = monthLabel(key);
  return year === currentYear ? month.slice(0, 3) : `${month.slice(0, 3)} ’${String(year).slice(2)}`;
}

/** Tiny bar per period (oldest → newest): height = spent, tick = budget. */
function MiniBars({ points }: { points: PeriodPoint[] }) {
  const max = Math.max(1, ...points.map((p) => Math.max(p.spent, p.plan ?? 0)));
  return (
    <span className="mini-bars" aria-hidden="true">
      {points.map((p, i) => {
        const current = i === points.length - 1;
        if (p.plan === null && !p.spent) return <span key={p.month} className="mb empty" />;
        return (
          <span key={p.month} className={`mb${current ? ' now' : ''}${isOver(p) ? ' over' : ''}`}>
            <span className="fill" style={{ height: `${Math.max(6, (p.spent / max) * 100)}%` }} />
            {p.plan !== null && p.plan > 0 && <span className="tick" style={{ bottom: `${(p.plan / max) * 100}%` }} />}
          </span>
        );
      })}
    </span>
  );
}

interface PeekProps {
  points: PeriodPoint[];
  name: string;
  open: boolean;
  onToggle: () => void;
}

/** One quiet row under the line picker: this period at a glance, tap for earlier periods. */
export function HistoryPeek({ points, name, open, onToggle }: PeekProps) {
  const now = points[points.length - 1];
  return (
    <button type="button" className="history-peek" aria-expanded={open} aria-controls="line-history" onClick={onToggle}>
      <span className="hp-text">
        <span className="hp-label">{name} this period</span>
        <span className={`hp-value amt-out${isOver(now) ? ' over' : ''}`}>
          {eur(now.spent, { cents: now.spent % 1 !== 0 })}
          <span className="muted"> / {now.plan ? eur(now.plan) : 'no budget'}</span>
        </span>
      </span>
      <MiniBars points={points} />
      <span className="hp-chev" aria-hidden="true">›</span>
    </button>
  );
}

interface SheetProps {
  points: PeriodPoint[];
  name: string;
  onClose: () => void;
}

/** Budget vs spent for the picked line, newest period first. Slides over the keypad. */
export function HistorySheet({ points, name, onClose }: SheetProps) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);

  const year = monthLabel(points[points.length - 1].month).year;
  const max = Math.max(1, ...points.map((p) => Math.max(p.spent, p.plan ?? 0)));
  const avg = historyAverages(points);
  const rows = [...points].reverse();

  return (
    <section id="line-history" className="glass history-sheet" aria-label={`${name}: earlier periods`}>
      <div className="hs-head">
        <div className="head-stack tight">
          <span className="eyebrow small">Last {points.length} periods</span>
          <h2>{name}</h2>
        </div>
        <button type="button" className="icon-btn" aria-label="Close history" onClick={onClose}>×</button>
      </div>

      <div className="hs-rows">
        {rows.map((p, i) => (
          <div key={p.month} className={`hs-row${p.plan === null ? ' none' : ''}`}>
            <span className="hs-month">{shortMonth(p.month, year)}{i === 0 && <span className="hs-now">now</span>}</span>
            <span className="hs-track">
              {p.plan !== null && <span className={`fill${isOver(p) ? ' over' : ''}`} style={{ width: `${(p.spent / max) * 100}%` }} />}
              {p.plan !== null && p.plan > 0 && <span className="tick" style={{ left: `${(p.plan / max) * 100}%` }} />}
            </span>
            <span className={`hs-amt amt-out${isOver(p) ? ' over' : ''}`}>
              {p.plan === null ? <span className="muted">not in plan</span> : <>{eur(Math.round(p.spent))}<span className="muted"> / {eur(Math.round(p.plan))}</span></>}
            </span>
          </div>
        ))}
      </div>

      <p className="hs-foot amt-out">
        {avg
          ? <>Avg <b>{eur(Math.round(avg.spent))}</b> spent of {eur(Math.round(avg.plan))} over {avg.periods} earlier {avg.periods === 1 ? 'period' : 'periods'}{avg.overCount ? ` · over in ${avg.overCount}` : ''}</>
          : 'No earlier periods for this line yet. History builds up as months roll over.'}
      </p>
    </section>
  );
}
