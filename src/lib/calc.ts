import type { Benchmark, Group, MonthPlan, Txn } from './types';

export interface LineView {
  id: string;
  name: string;
  plan: number;
  actual: number;
  left: number;
  txns: Txn[];
  /** Paid from savings, not salary. */
  fromSavings: boolean;
}

export interface GroupView {
  group: Group;
  /** All lines, including any paid from savings. */
  plan: number;
  actual: number;
  left: number;
  /** The part of plan / actual on lines paid from savings. */
  savingsPlan: number;
  savingsActual: number;
  share: number; // your part of the salary-funded plan / your own income
  /** Your part of the salary-funded plan ((plan − savingsPlan) × split). */
  yours: number;
  split: number;
  /** 'bad' = outside the guideline, 'good' = meets a minimum, 'none' = not evaluated */
  bench: 'bad' | 'good' | 'ok' | 'none';
  lines: LineView[];
}

export interface IncomeView {
  id: string;
  name: string;
  plan: number;
  received: number;
  /** plan − received: still to come (negative = more came in than planned) */
  left: number;
  txns: Txn[];
  auto?: 'partner';
}

export interface MonthView {
  /** Planned income (sum of sources, including the partner's share of shared groups). */
  income: number;
  /** Planned income without the partner's share: what the guidelines measure against. */
  ownIncome: number;
  /** What your partner is expected to contribute for shared groups. */
  partnerShare: number;
  adults: number;
  incomeReceived: number;
  incomeSources: IncomeView[];
  /** Salary-funded only: groups paid from savings are left out of plan / actual / left / unplanned. */
  plan: number;
  actual: number;
  left: number;
  unplanned: number; // income − plan
  /** Groups paid from savings, tracked on their own. */
  savingsPlan: number;
  savingsActual: number;
  savingsLeft: number;
  lineCount: number;
  groups: GroupView[];
  dayToDayLeft: number;
  dayToDayPlan: number;
  dayToDaySpent: number;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** The guideline's target for this household: amounts with a per-adult figure scale with adults. */
export function benchTarget(b: Benchmark, adults: number): number | null {
  if (b.kind === 'note') return null;
  if (b.kind === 'amount' && b.perAdult) return b.perAdult * adults;
  return b.value;
}

export function benchLabel(b: Benchmark, adults: number): string {
  if (b.kind === 'amount' && b.perAdult) return `~ €${Math.round(b.perAdult * adults)}`;
  return b.label;
}

/**
 * Share guidelines (housing ≤ 35%, saving ≥ 10%) compare YOUR part of a shared group with YOUR income.
 * Amount guidelines (groceries ~ €X) compare the whole household's plan with the household figure.
 */
export function benchStatus(g: Group, yours: number, full: number, ownIncome: number, adults: number): GroupView['bench'] {
  const b = g.benchmark;
  if (!b || b.kind === 'note' || !ownIncome) return 'none';
  const target = benchTarget(b, adults) ?? 0;
  if (b.kind === 'maxShare') return yours / ownIncome > target ? 'bad' : 'ok';
  if (b.kind === 'minShare') return yours / ownIncome >= target ? 'good' : 'bad';
  return full > target ? 'bad' : 'ok';
}

export function computeMonth(plan: MonthPlan, txns: Txn[], opts: { adults?: number } = {}): MonthView {
  const adults = Math.max(1, opts.adults ?? 1);
  const salaryPlan = (g: Group) => sum(g.lines.filter((l) => !l.fromSavings).map((l) => l.plan));
  const partnerShare = sum(plan.groups.map((g) => salaryPlan(g) * (1 - (g.split ?? 1))));
  const sourcePlan = (s: MonthPlan['incomeSources'][number]) => (s.auto === 'partner' ? Math.round(partnerShare * 100) / 100 : s.plan);
  const income = sum(plan.incomeSources.map(sourcePlan));
  const hasPartnerSource = plan.incomeSources.some((s) => s.auto === 'partner');
  const ownIncome = income - (hasPartnerSource ? partnerShare : 0);
  const byLine = new Map<string, Txn[]>();
  for (const t of txns) {
    const list = byLine.get(t.lineId);
    if (list) list.push(t);
    else byLine.set(t.lineId, [t]);
  }
  const groups: GroupView[] = plan.groups.map((g) => {
    const lines = g.lines.map((l) => {
      const ts = (byLine.get(l.id) || []).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
      const actual = sum(ts.map((t) => t.amount));
      return { id: l.id, name: l.name, plan: l.plan, actual, left: l.plan - actual, txns: ts, fromSavings: !!l.fromSavings };
    });
    const p = sum(lines.map((l) => l.plan));
    const a = sum(lines.map((l) => l.actual));
    const saved = lines.filter((l) => l.fromSavings);
    const sp = sum(saved.map((l) => l.plan));
    const sa = sum(saved.map((l) => l.actual));
    const split = g.split ?? 1;
    const yours = (p - sp) * split;
    return {
      group: g, plan: p, actual: a, left: p - a, savingsPlan: sp, savingsActual: sa, yours, split,
      share: ownIncome ? yours / ownIncome : 0,
      bench: benchStatus(g, yours, p - sp, ownIncome, adults),
      lines,
    };
  });
  const savingsPlan = sum(groups.map((g) => g.savingsPlan));
  const savingsActual = sum(groups.map((g) => g.savingsActual));
  const p = sum(groups.map((g) => g.plan)) - savingsPlan;
  const a = sum(groups.map((g) => g.actual)) - savingsActual;
  const d2d = groups.filter((g) => g.group.dayToDay);
  const d2dPlan = sum(d2d.map((g) => g.plan - g.savingsPlan));
  const d2dSpent = sum(d2d.map((g) => g.actual - g.savingsActual));
  const incomeSources: IncomeView[] = plan.incomeSources.map((s) => {
    const ts = (byLine.get(s.id) || []).sort((x, y) => y.date.localeCompare(x.date) || y.createdAt - x.createdAt);
    const received = sum(ts.map((t) => t.amount));
    const sp = sourcePlan(s);
    return { id: s.id, name: s.name, plan: sp, received, left: sp - received, txns: ts, auto: s.auto };
  });
  return {
    income, ownIncome, partnerShare, adults, incomeReceived: sum(incomeSources.map((s) => s.received)), incomeSources,
    plan: p, actual: a, left: p - a, unplanned: income - p,
    savingsPlan, savingsActual, savingsLeft: savingsPlan - savingsActual,
    lineCount: sum(groups.map((g) => g.lines.length)),
    groups,
    dayToDayPlan: d2dPlan, dayToDaySpent: d2dSpent, dayToDayLeft: d2dPlan - d2dSpent,
  };
}

/** Plan-vs-actual summary for a finished month. */
export function reviewSummary(view: MonthView) {
  const lines = view.groups.flatMap((g) => g.lines).filter((l) => l.plan > 0 || l.actual > 0);
  const over = lines.filter((l) => l.actual > l.plan + 0.005);
  return {
    score: lines.length ? Math.round(((lines.length - over.length) / lines.length) * 100) : 100,
    overAmount: sum(over.map((l) => l.actual - l.plan)),
    overCount: over.length,
  };
}
