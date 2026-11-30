import type { AppData, MonthKey } from './types';
import { addMonths, cycleRange, monthLabel, toISODate } from './cycle';
import { computeMonth } from './calc';
import { evaluateGuidelines } from './guidelines';
import { payeeKey } from './bankMatch';
import { eur } from './format';

export interface Insight {
  id: string;
  title: string;
  /** Euros a month this is about: what could be saved or what it costs. Used to rank. */
  amount: number;
  detail: string;
}

/**
 * Concrete places where money could go further, ranked by euros a month. Uses the plan for `month`
 * and real spending from the last finished period (the one before `month`).
 */
export function spendingInsights(data: AppData, month: MonthKey): Insight[] {
  const adults = data.settings.household?.adults ?? 1;
  const plan = data.months[month];
  if (!plan) return [];
  const out: Insight[] = [];

  // 1. Planned above a published guideline.
  for (const r of evaluateGuidelines(plan, adults)) {
    if (r.gap > Math.max(10, r.target * 0.1)) {
      out.push({
        id: `g-${r.g.id}`,
        title: `${r.g.label} is planned ${eur(Math.round(r.gap))} above the guideline`,
        amount: r.gap,
        detail: `${eur(Math.round(r.planned))} planned vs ${eur(Math.round(r.target))} for ${adults} ${adults === 1 ? 'adult' : 'adults'}. ${r.g.note}`,
      });
    }
  }

  // Real spending from the last finished period.
  const prev = addMonths(month, -1);
  const prevPlan = data.months[prev];
  const prevName = monthLabel(prev).month;
  const prevTxns = data.txns.filter((t) => t.month === prev && t.kind !== 'income');
  if (prevPlan && prevTxns.length) {
    const view = computeMonth(prevPlan, prevTxns, { adults });

    // 2. Lines that ran over plan.
    const over = view.groups.flatMap((g) => g.lines).filter((l) => l.actual - l.plan > 15).sort((a, b) => (b.actual - b.plan) - (a.actual - a.plan));
    for (const l of over.filter((x) => x.id !== 'eatingout').slice(0, 3)) {
      const biggest = [...l.txns].sort((a, b) => b.amount - a.amount)[0];
      const excess = l.actual - l.plan;
      // One big payment far above a small monthly plan is usually a yearly bill (water board tax, insurance).
      if (biggest && biggest.amount >= excess * 0.8 && biggest.amount > Math.max(3 * l.plan, 100)) {
        out.push({
          id: `y-${l.id}`,
          title: `One-off ${eur(Math.round(biggest.amount))} on ${l.name} in ${prevName}`,
          amount: biggest.amount / 12,
          detail: `${biggest.note ?? 'A single payment'} looks like a yearly bill. Setting aside ${eur(Math.round(biggest.amount / 12))} a month keeps it from blowing one month.`,
        });
        continue;
      }
      out.push({
        id: `o-${l.id}`,
        title: `${l.name} went ${eur(Math.round(excess))} over in ${prevName}`,
        amount: excess,
        detail: `${eur(Math.round(l.actual))} spent vs ${eur(Math.round(l.plan))} planned${biggest ? `; biggest: ${biggest.note ?? 'entry'} ${eur(biggest.amount)}` : ''}.`,
      });
    }

    // 3. Eating out, as count, average and against plan.
    const eat = prevTxns.filter((t) => t.lineId === 'eatingout');
    const eatTotal = eat.reduce((a, t) => a + t.amount, 0);
    const eatPlan = view.groups.flatMap((g) => g.lines).find((l) => l.id === 'eatingout')?.plan ?? 0;
    if (eat.length >= 3) {
      const avg = eatTotal / eat.length;
      out.push({
        id: 'eat',
        title: `Eating out: ${eat.length}× in ${prevName}, ${eur(Math.round(eatTotal))}`,
        amount: Math.max(eatTotal - eatPlan, avg * 4),
        detail: `About ${eur(Math.round(avg))} a visit, against ${eatPlan ? eur(Math.round(eatPlan)) : 'nothing'} planned. One fewer a week saves roughly ${eur(Math.round(avg * 4))} a month.`,
      });
    }
  }

  // 4. Small repeat purchases and recurring fees, straight from the bank (confirmed or not).
  const from = toISODate(cycleRange(prev, data.settings.paydayDay).start);
  const to = toISODate(cycleRange(month, data.settings.paydayDay).start);
  const range = (d: string) => d >= from && d < to;
  const spends = data.bank.txns.filter((b) => b.amount < 0 && (b.status === 'new' || b.status === 'matched') && range(b.date));
  const byPayee = new Map<string, { name: string; n: number; total: number }>();
  for (const b of spends) {
    const k = payeeKey(b.payee) || b.payee.toLowerCase();
    const e = byPayee.get(k) ?? { name: b.payee.replace(/^(to|transfer to)\s+/i, '').replace(/\s+via\s+.*$/i, ''), n: 0, total: 0 };
    e.n += 1;
    e.total += -b.amount;
    byPayee.set(k, e);
  }
  for (const [k, e] of byPayee) {
    const avg = e.total / e.n;
    if (e.n >= 4 && avg <= 15 && !/ovpay|\bns\b/.test(k)) {
      out.push({
        id: `h-${k}`,
        title: `${e.name}: ${e.n}× in ${prevName}`,
        amount: e.total,
        detail: `Small buys add up: ${eur(Math.round(e.total))} a month, ${eur(avg, { cents: true })} each.`,
      });
    }
    if (/plan fee|monthly fee|subscription fee|abonnement/.test(k) || /metal plan|premium plan|plus plan/i.test(e.name)) {
      out.push({
        id: `f-${k}`,
        title: `${e.name}: ${eur(e.total, { cents: true })} a month`,
        amount: e.total,
        detail: 'A bank or app plan fee. Worth checking the plan still earns its cost.',
      });
    }
  }

  // De-duplicate (a payee can be both a habit and a fee) and rank.
  const seen = new Set<string>();
  return out
    .sort((a, b) => b.amount - a.amount)
    .filter((i) => (seen.has(i.title) ? false : (seen.add(i.title), true)))
    .slice(0, 6);
}

