import type { AppData, Group } from './types';
import { monthKeyForDate } from './cycle';
import { emptyBank, emptySandbox } from './migrate';

export const SWATCHES = ['#6E9BD1', '#7FC29B', '#D9B45A', '#D98A9A', '#A68CD1', '#5FBFC4', '#9FA7B2', '#C99A6E', '#8FB8A0'];

const L = (id: string, name: string, plan: number) => ({ id, name, plan });

/**
 * Made-up sample budget used on first run. Every figure here ships in the public JavaScript,
 * so keep it generic: never put real amounts, providers or personal lines in it.
 * Line ids match the bank-suggestion rules in bankMatch.ts (food, eatingout, ov, heating…).
 */
export function seedGroups(): Group[] {
  return [
    {
      id: 'housing', name: 'Housing', color: SWATCHES[0], dayToDay: false,
      benchmark: { kind: 'maxShare', value: 0.35, label: '≤ 35%' },
      lines: [
        L('rent', 'Rent', 1200), L('internet', 'Internet', 45), L('mobile', 'Mobile', 20),
        L('electricity', 'Electricity', 70), L('heating', 'Heating', 60),
        L('water', 'Water', 20), L('insurance', 'Insurance', 130),
      ],
    },
    {
      id: 'groceries', name: 'Groceries', color: SWATCHES[1], dayToDay: true,
      lines: [
        L('food', 'Food', 350), L('drinks', 'Drinks', 30), L('eatingout', 'Eating out & take-away', 80),
        L('toiletries', 'Toiletries', 30),
      ],
    },
    {
      id: 'setaside', name: 'Savings & debt', color: SWATCHES[2], dayToDay: false,
      benchmark: { kind: 'minShare', value: 0.1, label: '≥ 10%' },
      lines: [L('savings', 'Savings / investing', 400)],
    },
    {
      id: 'health', name: 'Health', color: SWATCHES[3], dayToDay: false,
      lines: [L('medical', 'Health insurance', 150), L('gym', 'Gym', 35)],
    },
    {
      id: 'misc', name: 'Miscellaneous', color: SWATCHES[4], dayToDay: true,
      lines: [L('gifts', 'Gifts', 50), L('clothing', 'Clothing', 60)],
    },
    {
      id: 'subs', name: 'Subscriptions', color: SWATCHES[5], dayToDay: false,
      lines: [L('streaming', 'Streaming', 15), L('cloud', 'Cloud storage', 3)],
    },
    {
      id: 'transport', name: 'Transport', color: SWATCHES[6], dayToDay: true,
      lines: [L('ov', 'Public transport', 60)],
    },
  ];
}

/** Sample budget for the current cycle (payday on the 24th). */
export function seedData(): AppData {
  const paydayDay = 24;
  return {
    version: 1,
    settings: { paydayDay },
    months: { [monthKeyForDate(new Date(), paydayDay)]: { incomeSources: [{ id: 'inc-salary', name: 'Salary', plan: 3500 }], groups: seedGroups() } },
    txns: [],
    bank: emptyBank(),
    sandbox: emptySandbox(),
  };
}

export function blankData(paydayDay: number): AppData {
  return {
    version: 1,
    settings: { paydayDay },
    months: { [monthKeyForDate(new Date(), paydayDay)]: { incomeSources: [{ id: 'inc-salary', name: 'Salary', plan: 0 }], groups: [] } },
    txns: [],
    bank: emptyBank(),
    sandbox: emptySandbox(),
  };
}
