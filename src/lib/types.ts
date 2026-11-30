/** 'YYYY-MM' — the calendar month a budget cycle ends in (24 Oct – 23 Nov is '2026-11'). */
export type MonthKey = string;

export type Benchmark =
  | { kind: 'maxShare'; value: number; label: string } // e.g. housing ≤ 35% of income
  | { kind: 'minShare'; value: number; label: string } // e.g. saving ≥ 10% of income
  | { kind: 'amount'; value: number; label: string; perAdult?: number } // e.g. groceries ~ €292,50 per adult
  | { kind: 'note'; label: string }; // shown, not evaluated

export interface Line {
  id: string;
  name: string;
  plan: number;
  /** Income sources only: 'partner' = planned amount is worked out from the shared groups. */
  auto?: 'partner';
  /**
   * Spending lines only: paid from savings, not from this month's salary (e.g. notary fees for a house purchase).
   * Still tracked plan vs actual, but kept out of the salary totals, salary split, day-to-day and guidelines.
   */
  fromSavings?: boolean;
}

export interface Group {
  id: string;
  name: string;
  color: string;
  /** Counts toward "day-to-day left" and shows first in Quick add. */
  dayToDay: boolean;
  benchmark?: Benchmark;
  /** Your share of this group when it's shared with your partner (0.5 = 50/50). Missing = all yours. */
  split?: number;
  lines: Line[];
}

export interface MonthPlan {
  /** Planned income per source (salary, transfers, bonus…). Ids start with 'inc-'. */
  incomeSources: Line[];
  groups: Group[];
}

export interface Txn {
  id: string;
  month: MonthKey;
  lineId: string;
  amount: number;
  /** 'YYYY-MM-DD' */
  date: string;
  note?: string;
  createdAt: number;
  /** 'income' = money received on an income source (lineId is the source id). Default: spending. */
  kind?: 'income';
  /** Set when this came from (or was reconciled with) a bank transaction. */
  bankId?: string;
}

/** One row from a bank export, waiting in the review inbox or already handled. */
export interface BankTxn {
  /** Stable hash of account + date + amount + text, so re-importing the same file adds nothing. */
  id: string;
  /** 'bunq' | 'revolut' | 'csv' */
  bank: string;
  account: string;
  /** 'YYYY-MM-DD' */
  date: string;
  /** Negative = money out, positive = money in. */
  amount: number;
  payee: string;
  description: string;
  /** Counterparty IBAN / account when the export has one (used to spot transfers between own accounts). */
  counterparty?: string;
  /** Bank's own transaction type when given (Revolut: 'Card Payment', 'Transfer', 'Topup'…). */
  kind?: string;
  status: 'new' | 'matched' | 'transfer' | 'ignored';
  /** The budget transaction it became ('created') or was reconciled with ('linked', e.g. a quick add). */
  txnId?: string;
  link?: 'created' | 'linked';
  /** When linking replaced a sheet/hand figure with the bank amount: the old figure, for Undo. */
  prevAmount?: number;
}

export interface BankState {
  txns: BankTxn[];
  /** Learned payee → line id (or income source id). */
  rules: Record<string, string>;
  /** IBANs / account names that are yours; money between them is a transfer, not spending. */
  ownAccounts: string[];
}

export interface Settings {
  /** Day of the month salary arrives; the cycle runs from this day to the day before it next month. */
  paydayDay: number;
  /** Vibration / tick feedback on supported phones. Missing = on. */
  haptics?: boolean;
  /** Who the budget is for: guidelines scale with adults; the partner's share of shared groups is tracked. */
  household?: { adults: number; partner?: string };
}

/** One thing bought in a typical week, in the grocery sandbox. Weekly cost = qty × price × perWeek. */
export interface GroceryItem {
  id: string;
  name: string;
  /** How many units per purchase (e.g. 2 packs). */
  qty: number;
  /** Price of one unit in euros. */
  price: number;
  /** Purchases per week (0.5 = every other week). */
  perWeek: number;
}

/** Grocery planning sandbox. Changing it never touches the budget until you apply it on purpose. */
export interface GrocerySandbox {
  items: GroceryItem[];
  /** Budget line ids the estimate is compared with. Missing = every line of the Groceries group. */
  compareLineIds?: string[];
  /** Line that "Use as plan" writes the monthly estimate to. Missing = the first compared line. */
  targetLineId?: string;
}

export interface SandboxState {
  groceries: GrocerySandbox;
}

export interface AppData {
  version: 1;
  settings: Settings;
  months: Record<MonthKey, MonthPlan>;
  txns: Txn[];
  bank: BankState;
  /** Planning playgrounds that don't change the budget. */
  sandbox: SandboxState;
}
