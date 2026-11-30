import type { AppData, BankState, GroceryItem, Group, Line, MonthPlan, SandboxState } from './types';

export const emptyBank = (): BankState => ({ txns: [], rules: {}, ownAccounts: [] });
export const emptySandbox = (): SandboxState => ({ groceries: { items: [] } });

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Keeps well-formed sandbox data; anything missing or broken starts empty. */
function normalizeSandbox(raw: unknown): SandboxState {
  const g = (raw as Partial<SandboxState> | undefined)?.groceries;
  if (!g || !Array.isArray(g.items)) return emptySandbox();
  const items: GroceryItem[] = g.items
    .filter((i): i is GroceryItem => !!i && typeof i.id === 'string')
    .map((i) => ({ id: i.id, name: typeof i.name === 'string' ? i.name : '', qty: num(i.qty, 1), price: num(i.price, 0), perWeek: num(i.perWeek, 1) }));
  const ids = Array.isArray(g.compareLineIds) ? g.compareLineIds.filter((x): x is string => typeof x === 'string') : undefined;
  return {
    groceries: {
      items,
      ...(ids ? { compareLineIds: ids } : {}),
      ...(typeof g.targetLineId === 'string' ? { targetLineId: g.targetLineId } : {}),
    },
  };
}

/** Sum of planned income for a month. */
export const plannedIncome = (p: MonthPlan) => p.incomeSources.reduce((a, s) => a + s.plan, 0);

type LegacyMonth = Partial<MonthPlan> & { income?: number };

function savingsToLines(g: Group & { fromSavings?: boolean }): Group {
  if (!('fromSavings' in g)) return g;
  const { fromSavings, ...rest } = g;
  return fromSavings ? { ...rest, lines: rest.lines.map((l) => ({ ...l, fromSavings: true })) } : rest;
}

/**
 * Brings saved data and import files up to the current shape:
 * - months with a single `income` number get one "Salary" income source
 * - data without bank state gets an empty one
 * - data without a sandbox (added Nov 2026) gets an empty grocery sandbox
 * - a group marked "paid from savings" (briefly a group setting, Nov 2026) marks each of its lines instead
 * Returns null when it isn't Coster Budget data at all.
 */
export function normalizeData(raw: unknown): AppData | null {
  const d = raw as Partial<AppData> & { months?: Record<string, LegacyMonth> };
  if (!d || d.version !== 1 || typeof d.months !== 'object' || !Array.isArray(d.txns) || !d.settings) return null;
  const months: AppData['months'] = {};
  for (const [k, m] of Object.entries(d.months)) {
    const sources: Line[] = Array.isArray(m.incomeSources)
      ? m.incomeSources
      : [{ id: 'inc-salary', name: 'Salary', plan: typeof m.income === 'number' ? m.income : 0 }];
    const groups = (Array.isArray(m.groups) ? m.groups : []).map((g) =>
      // The design's ~€585 groceries figure is replaced by Nibud's food guideline on the food lines.
      (g.id === 'groceries' && g.benchmark?.kind === 'amount') || (g.benchmark?.kind === 'note' && /157 \/ adult|11% CBS/.test(g.benchmark.label))
        ? { ...g, benchmark: undefined }
        : g).map(savingsToLines);
    months[k] = { incomeSources: sources, groups };
  }
  const bank = d.bank && Array.isArray(d.bank.txns) ? { ...emptyBank(), ...d.bank } : emptyBank();
  return { version: 1, settings: d.settings, months, txns: d.txns, bank, sandbox: normalizeSandbox(d.sandbox) };
}
