import { useState } from 'react';
import type { MonthView } from '../lib/calc';
import { haptic } from '../lib/haptics';
import { benchTarget } from '../lib/calc';
import { evaluateGuidelines } from '../lib/guidelines';
import type { Insight } from '../lib/insights';
import type { MonthPlan } from '../lib/types';
import { reviewSummary } from '../lib/calc';
import { eur, pct } from '../lib/format';
import { InfoTip } from './InfoTip';

/** Plain-language explainer for the guideline comparison, shared by the panel and the table's TYPICAL column. */
export function GuidelinesHelp() {
  return (
    <InfoTip label="How the guidelines work" width={320}>
      <b className="ip-title">How “Vs guidelines” works</b>
      <p>Each row compares what you <em>planned</em> with a reference, sized to your household in Settings.</p>
      <ul>
        <li><span className="ip-key bar" /> The bar is your plan.</li>
        <li><span className="ip-key tick" /> The white tick is the reference.</li>
        <li><b className="amber-t">Amber</b> means above it (or, for saving, below the floor).</li>
        <li><b className="green-t">Green</b> means you meet a floor, like saving at least 10%.</li>
      </ul>
      <p>
        <b>Amounts are Nibud’s published figures:</b> food &amp; drink €495 a month for 2 adults (their minimum healthy package; your Food,
        Drinks and Supplements lines count toward it), electricity €46,50, water €21,85. Heating is compared with Nibud’s gas average
        for a flat (€114), which is only rough for stadswarmte.
      </p>
      <p><b>Percentages are rules of thumb</b>, not Nibud figures: housing up to about 35% of income, saving at least 10%.</p>
      <p className="ip-muted">Nibud publishes no 2-adult figures for personal care, clothing or phone, so those aren’t compared. Above a reference is a choice, not a mistake; it shows where the room is.</p>
    </InfoTip>
  );
}

export function SalarySplit({ view }: { view: MonthView }) {
  // Salary-funded part of each group; lines paid from savings aren't part of the salary.
  const groups = view.groups.map((g) => ({ ...g, plan: g.plan - g.savingsPlan })).filter((g) => g.plan > 0.005);
  const base = Math.max(view.income, view.plan);
  return (
    <section className="glass panel">
      <h2>Where the salary goes</h2>
      <div className="split-bar" role="img" aria-label="Salary split by group">
        {groups.map((g) => (
          <div key={g.group.id} style={{ width: `${base ? (g.plan / base) * 100 : 0}%`, background: g.group.color }} />
        ))}
      </div>
      <div className="legend">
        {groups.map((g) => (
          <div key={g.group.id} className="legend-row">
            <span className="sw" style={{ background: g.group.color }} />
            <span className="nm">{g.group.name}</span>
            <span className="v amt-pct">{pct(g.plan, view.income)}</span>
          </div>
        ))}
        {view.unplanned > 0.005 && (
          <div className="legend-row">
            <span className="sw" style={{ background: 'var(--rule)' }} />
            <span className="nm">Not yet planned</span>
            <span className="v amt-pct">{pct(view.unplanned, view.income)}</span>
          </div>
        )}
      </div>
    </section>
  );
}

interface Row { id: string; name: string; shown: string; pct?: boolean; label: string; v: number; target: number; tone: 'bad' | 'good' | 'ok' }

export function Guidelines({ view, plan }: { view: MonthView; plan: MonthPlan }) {
  const rows: Row[] = [];
  // Rules of thumb on whole groups, measured against your own income.
  for (const g of view.groups) {
    const b = g.group.benchmark;
    if (!b || b.kind === 'note' || b.kind === 'amount' || !view.ownIncome) continue;
    rows.push({
      id: g.group.id,
      name: g.group.name + (g.split < 1 ? ` · your ${Math.round(g.split * 100)}%` : ''),
      shown: `${Math.round(g.share * 100)}%`, pct: true, label: b.label.replace(/\s/g, ''),
      v: g.share, target: benchTarget(b, view.adults) ?? 0,
      tone: g.bench === 'bad' ? 'bad' : g.bench === 'good' ? 'good' : 'ok',
    });
  }
  // Nibud amounts on specific lines.
  for (const r of evaluateGuidelines(plan, view.adults)) {
    rows.push({
      id: r.g.id, name: r.g.label, shown: eur(Math.round(r.planned)), label: `€${Math.round(r.target)}`,
      v: r.planned, target: r.target, tone: r.gap > r.target * 0.1 ? 'bad' : 'ok',
    });
  }
  if (!rows.length) return null;
  return (
    <section className="glass panel">
      <div className="panel-title">
        <h2>Vs guidelines</h2>
        <GuidelinesHelp />
      </div>
      {rows.map((i) => {
        const scale = Math.max(i.v, i.target) * 1.15 || 1;
        const color = i.tone === 'bad' ? 'var(--amber)' : i.tone === 'good' ? 'var(--accent)' : 'var(--ink-2)';
        return (
          <div key={i.id} className="bench-item">
            <div className="bench-top">
              <span className="nm">{i.name}</span>
              <span className="v"><span className={i.pct ? 'amt-pct' : 'amt-out'} style={{ color }}>{i.shown}</span> <span className="muted">/ {i.label}</span></span>
            </div>
            <div className="bench-track">
              <div className="fill" style={{ width: `${(i.v / scale) * 100}%`, background: i.tone === 'bad' ? 'var(--amber)' : 'var(--ink-2)' }} />
              <div className="tick" style={{ left: `${(i.target / scale) * 100}%` }} />
            </div>
          </div>
        );
      })}
      <span className="foot-note">Plan vs Nibud ({view.adults} {view.adults === 1 ? 'adult' : 'adults'}) · % are rules of thumb</span>
    </section>
  );
}

/** Wraps each € amount in running text so "hide expenses" blurs just the figures. */
function blurAmounts(text: string) {
  return text.split(/(−?€[\d.,]*\d)/).map((part, k) => (k % 2 ? <span key={k} className="amt-out">{part}</span> : part));
}

/** Ranked spending insights. Collapsed to a one-line summary until opened. */
export function InsightsPanel({ items }: { items: Insight[] }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  const top = Math.round(items[0].amount);
  return (
    <section className={`glass panel insights${open ? ' open' : ''}`}>
      <button
        type="button"
        className="ins-head"
        aria-expanded={open}
        aria-controls="insights-list"
        onClick={() => { haptic('tap'); setOpen((o) => !o); }}
      >
        <span className="caret" aria-hidden="true">▸</span>
        <h2>Spending insights</h2>
        <span className="ins-sum mono">{items.length} · up to <span className="amt-out">{eur(top)}</span>/mo</span>
      </button>
      <div className={`collapse${open ? ' open' : ''}`}>
        <div className="collapse-inner">
          <ol id="insights-list" className="ins-list">
            {items.map((i) => (
              <li key={i.id}>
                <div className="ins-top">
                  <span className="ins-title">{blurAmounts(i.title)}</span>
                  <span className="ins-amt mono amt-out">{eur(Math.round(i.amount))}</span>
                </div>
                <p>{blurAmounts(i.detail)}</p>
              </li>
            ))}
          </ol>
          <span className="foot-note">Ranked by € a month · from last month’s bank data and your plan</span>
        </div>
      </div>
    </section>
  );
}

export function LastMonthCard({ label, view }: { label: string; view: MonthView }) {
  const r = reviewSummary(view);
  return (
    <section className="glass review-card" aria-label={`${label} review`}>
      <span className="big">{r.score}<span>%</span></span>
      <span className="review-text">
        <b>{label} review</b>
        <span className="stat-label">
          {r.overCount ? <><span className="amt-out">{eur(r.overAmount)}</span> over on {r.overCount} {r.overCount === 1 ? 'line' : 'lines'}</> : 'Every line on or under plan'}
        </span>
      </span>
    </section>
  );
}
