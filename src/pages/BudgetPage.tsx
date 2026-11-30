import { useMemo, useRef, useState } from 'react';
import { previousPlanKey, useStore } from '../lib/store';
import { computeMonth } from '../lib/calc';
import { addMonths, cycleProgress, cycleRange, monthKeyForDate, monthLabel, niceDate, shortDate } from '../lib/cycle';
import { href } from '../lib/router';
import { BudgetTable, INCOME_ID } from '../components/BudgetTable';
import { eur } from '../lib/format';
import { Guidelines, InsightsPanel, LastMonthCard, SalarySplit } from '../components/SidePanels';
import { spendingInsights } from '../lib/insights';
import { InlineAmount } from '../components/InlineEdit';
import { Counter } from '../components/Counter';
import { haptic } from '../lib/haptics';
import { useSwipe } from '../lib/motion';
import { SidebarBudget, useScrolledPast, type MonthSummary } from '../components/SidebarBudget';

export function BudgetPage() {
  const { data, dispatch } = useStore();
  const payday = data.settings.paydayDay;
  const [month, setMonth] = useState(() => monthKeyForDate(new Date(), payday));
  const [open, setOpenMap] = useState<Record<string, boolean>>({});
  const [slide, setSlide] = useState<'next' | 'prev' | null>(null);
  const swipeRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);

  const go = (delta: 1 | -1) => {
    haptic('select');
    setSlide(delta > 0 ? 'next' : 'prev');
    setMonth((m) => addMonths(m, delta));
  };
  useSwipe(swipeRef, { onNext: () => go(1), onPrev: () => go(-1) });

  const currentKey = monthKeyForDate(new Date(), payday);
  const pickMonth = (key: string) => {
    if (key === month) return;
    haptic('select');
    setSlide(key > month ? 'next' : 'prev');
    setMonth(key);
  };

  const plan = data.months[month];
  const txns = useMemo(() => data.txns.filter((t) => t.month === month), [data.txns, month]);
  const adults = data.settings.household?.adults ?? 1;
  const view = useMemo(() => (plan ? computeMonth(plan, txns, { adults }) : null), [plan, txns, adults]);

  const prevKey = addMonths(month, -1);
  // Only review a month once its cycle has ended.
  const prevPlan = cycleRange(prevKey, payday).end < new Date() ? data.months[prevKey] : undefined;
  const prevView = useMemo(
    () => (prevPlan ? computeMonth(prevPlan, data.txns.filter((t) => t.month === prevKey), { adults }) : null),
    [prevPlan, data.txns, prevKey, adults],
  );

  const { start, end } = cycleRange(month, payday);
  const progress = cycleProgress(month, payday);
  const { month: mName, year } = monthLabel(month);
  const next = addMonths(month, 1);
  const nextName = monthLabel(next).month;
  const sourceKey = previousPlanKey(data, month);

  // One line per period for the sidebar list: every month with a plan, plus this one and the one on screen.
  const summaries = useMemo<MonthSummary[]>(() => {
    // Salary-funded spending only: income and lines paid from savings stay out of the month totals.
    const savingsLines = new Set(Object.values(data.months).flatMap((p) => p.groups.flatMap((g) => g.lines.filter((l) => l.fromSavings).map((l) => l.id))));
    const spentBy = new Map<string, number>();
    for (const t of data.txns) {
      if (t.kind === 'income' || savingsLines.has(t.lineId)) continue;
      spentBy.set(t.month, (spentBy.get(t.month) ?? 0) + t.amount);
    }
    const keys = new Set([...Object.keys(data.months), currentKey, month]);
    return [...keys].map((k) => {
      const p = data.months[k];
      return {
        key: k,
        plan: p ? p.groups.reduce((a, g) => a + g.lines.reduce((b, l) => b + (l.fromSavings ? 0 : l.plan), 0), 0) : null,
        spent: spentBy.get(k) ?? 0,
      };
    });
  }, [data.months, data.txns, currentKey, month]);

  const insights = useMemo(() => (plan ? spendingInsights(data, month) : []), [data, plan, month]);

  const statsGone = useScrolledPast(statsRef, `${month}:${!!plan}`);

  const openIncome = () => {
    haptic('tap');
    setOpenMap((o) => ({ ...o, [INCOME_ID]: true }));
    requestAnimationFrame(() => document.getElementById('income-block')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  const allOpen = !!view && view.groups.length > 0 && view.groups.every((g) => open[g.group.id]);
  const setOpen = (id: string, v: boolean) => setOpenMap((o) => ({ ...o, [id]: v }));
  const toggleAll = () => {
    if (!view) return;
    haptic('tap');
    const o: Record<string, boolean> = {};
    view.groups.forEach((g) => { o[g.group.id] = !allOpen; });
    setOpenMap(o);
  };

  const copyToNext = () => {
    if (data.months[next] && !window.confirm(`${nextName} already has a plan. Replace it with ${mName}'s plan? Spending already recorded in ${nextName} is kept.`)) return;
    dispatch({ type: 'copyMonth', from: month, to: next });
    haptic('success');
    setSlide('next');
    setMonth(next);
  };

  const startMonth = (from?: string) => {
    dispatch({ type: 'createMonth', month, from });
    haptic('success');
  };

  return (
    <div ref={swipeRef} className="page-stack swipe-area">
      <div className="page-head">
        <div className="head-stack">
          <span className="eyebrow">
            {shortDate(start)} — {shortDate(end)}
            {progress ? ` · DAY ${progress.day}/${progress.days}` : ''}
          </span>
          <div className="month-title">
            <button className="icon-btn" aria-label="Previous month" onClick={() => go(-1)}>‹</button>
            <h1>{mName} <i>{year}</i></h1>
            <button className="icon-btn" aria-label="Next month" onClick={() => go(1)}>›</button>
          </div>
        </div>
        <div className="actions">
          {view && view.groups.length > 0 && <button className="btn" onClick={toggleAll}>{allOpen ? 'Collapse all' : 'Expand all'}</button>}
          {view && <button className="btn" onClick={copyToNext}>Copy to {nextName}</button>}
          <a className="btn btn-primary" href={href('add')}>+ Add spend</a>
        </div>
      </div>

      <SidebarBudget
        months={summaries}
        selected={month}
        current={currentKey}
        onPick={pickMonth}
        view={view}
        title={`${mName} ${year}`}
        dayLabel={progress ? `Day ${progress.day}/${progress.days}` : undefined}
        showTotals={statsGone}
      />
      <div key={month} className={`page-stack${slide ? ` slide-${slide}` : ''}`}>
      {!view || !plan ? (
        <section className="glass empty">
          <h2>No plan for {mName} yet</h2>
          <p>
            {sourceKey
              ? `Start from ${monthLabel(sourceKey).month}'s plan: same groups, lines and salary, with no spending yet. You can change anything after.`
              : 'Start a blank plan and add your groups and lines.'}
          </p>
          <div className="actions">
            {sourceKey && (
              <button className="btn btn-primary" onClick={() => startMonth(sourceKey)}>
                Start from {monthLabel(sourceKey).month}
              </button>
            )}
            <button className="btn" onClick={() => startMonth()}>Start blank</button>
          </div>
        </section>
      ) : (
        <>
          <div ref={statsRef} className="stats">
            <div className="glass stat">
              <span className="stat-label">Income</span>
              {plan.incomeSources.length === 1 && !plan.incomeSources[0].auto ? (
                <InlineAmount
                  value={plan.incomeSources[0].plan}
                  label={`Planned ${plan.incomeSources[0].name.toLowerCase()} this month`}
                  className="stat-value-btn"
                  onSave={(v) => dispatch({ type: 'updateIncomeSource', month, id: plan.incomeSources[0].id, patch: { plan: v } })}
                >
                  <Counter className="amt-in" value={view.income} />
                </InlineAmount>
              ) : (
                <button type="button" className="stat-value-btn" aria-label="Show income sources" onClick={openIncome}>
                  <Counter className="amt-in" value={view.income} />
                </button>
              )}
              <button type="button" className="stat-sub-btn" onClick={openIncome}>
                {view.incomeReceived > 0.005 ? <><span className="amt-in">{eur(view.incomeReceived)}</span> received</> : `payday ${niceDate(start)}`} · {plan.incomeSources.length} {plan.incomeSources.length === 1 ? 'source' : 'sources'}
              </button>
            </div>
            <div className="glass stat">
              <span className="stat-label">Planned</span>
              <Counter className="stat-value amt-out" value={view.plan} />
              <span className="stat-label">{view.lineCount} lines</span>
            </div>
            <div className={`glass stat${view.unplanned < -0.005 ? ' warn' : ''}`}>
              <span className="stat-label">{view.unplanned < -0.005 ? 'Planned over salary' : 'Salary not yet planned'}</span>
              <Counter className="stat-value amt-mix" tint="up-good" value={view.unplanned} style={{ color: view.unplanned < -0.005 ? 'var(--amber)' : undefined }} />
              <span className="stat-label">salary − plan</span>
            </div>
            <div className="glass stat">
              <span className="stat-label">Spent so far</span>
              <Counter className="stat-value amt-out" value={view.actual} />
              <span className="stat-label">{view.plan ? `${Math.round((view.actual / view.plan) * 100)}% of plan` : '—'}</span>
            </div>
          </div>

          <div className="split">
            <BudgetTable month={month} view={view} open={open} setOpen={setOpen} />
            <aside className="side">
              <SalarySplit view={view} />
              <Guidelines view={view} plan={plan} />
              <InsightsPanel items={insights} />
              {prevView && <LastMonthCard label={monthLabel(prevKey).month} view={prevView} />}
            </aside>
          </div>
        </>
      )}
      </div>
    </div>
  );
}
