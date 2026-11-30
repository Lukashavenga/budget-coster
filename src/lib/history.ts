import type { AppData, MonthKey } from './types';
import { addMonths } from './cycle';

export interface PeriodPoint {
  month: MonthKey;
  /** null when the line didn't exist in that period's plan. */
  plan: number | null;
  spent: number;
}

/**
 * Budget vs spent for one line over the last `n` periods, oldest first, ending with `upto`.
 * Lines keep their id when a month is copied forward, so a line can be followed across periods.
 */
export function lineHistory(data: AppData, lineId: string, upto: MonthKey, n = 6): PeriodPoint[] {
  const spentBy = new Map<MonthKey, number>();
  for (const t of data.txns) {
    if (t.lineId === lineId) spentBy.set(t.month, (spentBy.get(t.month) ?? 0) + t.amount);
  }
  const out: PeriodPoint[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const month = addMonths(upto, -i);
    const line = data.months[month]?.groups.flatMap((g) => g.lines).find((l) => l.id === lineId);
    out.push({ month, plan: line ? line.plan : null, spent: spentBy.get(month) ?? 0 });
  }
  return out;
}

/** Averages over earlier periods that had the line (excludes the current one). */
export function historyAverages(points: PeriodPoint[]) {
  const past = points.slice(0, -1).filter((p) => p.plan !== null);
  if (!past.length) return null;
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return {
    periods: past.length,
    spent: avg(past.map((p) => p.spent)),
    plan: avg(past.map((p) => p.plan as number)),
    overCount: past.filter((p) => p.spent > (p.plan as number) + 0.005).length,
  };
}
