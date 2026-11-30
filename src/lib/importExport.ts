import type { AppData, Group } from './types';
import { emptyBank, emptySandbox, normalizeData } from './migrate';
import { SWATCHES } from './seed';
import { uid } from './format';
import { cycleRange, monthKeyForDate, toISODate } from './cycle';

export function downloadJSON(data: AppData) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `coster-budget-${toISODate(new Date())}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

interface LegacyItem { name?: string; budgetedAmount?: number; actualAmount?: number }
interface LegacyCategory { name?: string; color?: string; items?: LegacyItem[] }
interface LegacyExport { incomeCategories?: LegacyCategory[]; expenseCategories?: LegacyCategory[]; monthStartDate?: number }

/**
 * Reads either a Coster Budget export or an export from the previous app
 * ({ incomeCategories, expenseCategories, monthStartDate }). Legacy actuals become
 * one transaction per line on the first day of the cycle.
 */
export function parseImport(text: string): AppData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  const current = normalizeData(raw);
  if (current) return current;

  const legacy = raw as LegacyExport;
  if (!legacy || !Array.isArray(legacy.expenseCategories)) throw new Error('This file is not a budget export.');

  const paydayDay = legacy.monthStartDate && legacy.monthStartDate >= 1 ? legacy.monthStartDate : 1;
  // The current cycle under the imported payday, not the one currently set.
  const month = monthKeyForDate(new Date(), paydayDay);
  const start = toISODate(cycleRange(month, paydayDay).start);
  const income = (legacy.incomeCategories || [])
    .flatMap((c) => c.items || [])
    .reduce((a, i) => a + (i.budgetedAmount || 0), 0);

  const txns: AppData['txns'] = [];
  const groups: Group[] = legacy.expenseCategories.map((c, gi) => ({
    id: uid(),
    name: c.name || `Group ${gi + 1}`,
    color: SWATCHES[gi % SWATCHES.length],
    dayToDay: false,
    lines: (c.items || []).map((i) => {
      const id = uid();
      if (i.actualAmount) {
        txns.push({ id: uid(), month, lineId: id, amount: i.actualAmount, date: start, note: 'Imported', createdAt: Date.now() });
      }
      return { id, name: i.name || 'Line', plan: i.budgetedAmount || 0 };
    }),
  }));

  return { version: 1, settings: { paydayDay }, months: { [month]: { incomeSources: [{ id: 'inc-salary', name: 'Salary', plan: income }], groups } }, txns, bank: emptyBank(), sandbox: emptySandbox() };
}
