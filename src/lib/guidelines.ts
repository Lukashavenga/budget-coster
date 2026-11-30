import type { MonthPlan } from './types';

/**
 * Reference amounts per month by household size (adults, no children), from Nibud.
 * Only figures Nibud actually publishes are listed; anything else is left out rather than guessed.
 *
 * Sources (read Nov 2026):
 * - Food: nibud.nl/onderwerpen/uitgaven/huishoudelijke-uitgaven — minimum healthy food package,
 *   "Berekeningen: juli Nibud 2026". Alleenstaande €272,52 · Stel €495,48 per month.
 * - Electricity / water: nibud.nl/onderwerpen/uitgaven/kosten-energie-water — 2 persons:
 *   electricity €46,50 (2.410 kWh, June 2026 tariffs), water €21,85 (95 m³, Jan 2026 tariffs).
 * - Gas: Nibud gives no per-person figure; a flat averages €114/month (June 2026). Used only as a
 *   rough comparison for district heating (stadswarmte).
 */
export interface LineGuideline {
  id: string;
  label: string;
  /** Budget line ids that count toward it (by the ids used in the standard plan). */
  lines: string[];
  /** Monthly amount by number of adults. */
  byAdults: Record<number, number>;
  note: string;
  source: string;
}

export const LINE_GUIDELINES: LineGuideline[] = [
  {
    id: 'food',
    label: 'Food & drink',
    lines: ['food', 'drinks', 'supplements'],
    byAdults: { 1: 272.52, 2: 495.48 },
    note: 'Nibud minimum for healthy eating at home. Above it is a choice, not a problem, but it is where the room is.',
    source: 'Nibud, July 2026',
  },
  {
    id: 'electricity',
    label: 'Electricity',
    lines: ['electricity'],
    byAdults: { 2: 46.5 },
    note: 'Average for 2 people (2.410 kWh a year).',
    source: 'Nibud, June 2026',
  },
  {
    id: 'water',
    label: 'Water',
    lines: ['water'],
    byAdults: { 2: 21.85 },
    note: 'Average for 2 people (95 m³ a year).',
    source: 'Nibud, Jan 2026',
  },
  {
    id: 'heating',
    label: 'Heating',
    lines: ['heating'],
    byAdults: { 1: 114, 2: 114 },
    note: 'Rough comparison only: Nibud gas average for a flat. Stadswarmte is priced differently.',
    source: 'Nibud, June 2026',
  },
];

export interface GuidelineResult {
  g: LineGuideline;
  planned: number;
  target: number;
  /** planned − target */
  gap: number;
}

/** Guidelines that apply to this month's plan and household size. */
export function evaluateGuidelines(plan: MonthPlan, adults: number): GuidelineResult[] {
  const lines = plan.groups.flatMap((g) => g.lines);
  return LINE_GUIDELINES.flatMap((g) => {
    const target = g.byAdults[adults];
    const matched = lines.filter((l) => g.lines.includes(l.id));
    if (target === undefined || !matched.length) return [];
    const planned = matched.reduce((a, l) => a + l.plan, 0);
    return [{ g, planned, target, gap: planned - target }];
  });
}
