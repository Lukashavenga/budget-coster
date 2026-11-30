import type { AppData, BankTxn, MonthKey, MonthPlan, Txn } from './types';
import { monthKeyForDate } from './cycle';
import { previousPlanKey } from './store';
import { uid } from './format';

/* ------------------------------------------------------------------ *
 * Transfers between your own accounts
 * ------------------------------------------------------------------ */

const DAY = 86_400_000;
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;

/**
 * Marks rows that are money moving between your own accounts, so nothing is counted twice:
 * - the counterparty is one of your accounts (an imported IBAN or one you added), or
 * - the same amount leaves one account and arrives in another within 3 days, or
 * - a plain Revolut "Top Up" (money you load from your own card or bank). A top-up that says
 *   "Payment from …" is real money in (salary, refunds) and is NOT a transfer.
 * Returns the ids to mark as transfers.
 */
export function detectTransfers(rows: BankTxn[], ownAccounts: string[]): string[] {
  const own = new Set([...ownAccounts.map((a) => a.replace(/\s+/g, '').toUpperCase()), ...rows.map((r) => r.account.toUpperCase())]);
  const out = new Set<string>();
  const open = rows.filter((r) => r.status === 'new' || r.status === 'transfer');

  for (const r of open) {
    if (r.counterparty && own.has(r.counterparty.toUpperCase()) && r.counterparty.toUpperCase() !== r.account.toUpperCase()) out.add(r.id);
    if (isPocketMove(r)) out.add(r.id);
    if (r.bank === 'revolut' && r.amount > 0 && /^top[- ]?up\b/i.test(r.payee.trim())) out.add(r.id);
  }
  // Pair opposite amounts across different accounts (a row already flagged, like a top-up, can still be one side).
  const paired = new Set<string>();
  const outgoing = open.filter((r) => r.amount < 0);
  const incoming = open.filter((r) => r.amount > 0);
  for (const o of outgoing) {
    if (paired.has(o.id)) continue;
    const match = incoming.find((i) => !paired.has(i.id) && i.account !== o.account && Math.abs(i.amount + o.amount) < 0.005 && days(i.date, o.date) <= 3);
    if (match) { paired.add(o.id); paired.add(match.id); out.add(o.id); out.add(match.id); }
  }
  // Paying one of your other banks by name (e.g. "Revolut" from bunq) when that bank's export is imported.
  const banks = new Set(rows.map((r) => r.bank));
  for (const r of open) {
    if (r.amount < 0 && [...banks].some((b) => b !== r.bank && b !== 'csv' && new RegExp(`\\b${b}\\b`, 'i').test(r.payee))) out.add(r.id);
  }
  return [...out];
}

/**
 * Rows too small to matter: card-verification cents, daily interest, closing an account.
 * They are set aside as ignored so the inbox only holds real decisions.
 */
export function detectNoise(rows: BankTxn[]): string[] {
  return rows.filter((r) => r.status === 'new' && Math.abs(r.amount) < 0.05).map((r) => r.id);
}

/**
 * Revolut pockets and sub-accounts: "From EUR Grocery", "To EUR Savings", "From Miscellaneous",
 * "Pocket Withdrawal". Money only moves between your own pots, so it is neither income nor spending.
 * People are written as full names ("From JOHN DOE"), so only "EUR …" pots and one-word sources match.
 */
export function isPocketMove(r: BankTxn): boolean {
  if (r.bank !== 'revolut' || (r.kind && !/transfer/i.test(r.kind))) return false;
  const d = r.payee.trim();
  // One-word "To X" can be a real payee ("To TicketingPayments"), so only incoming one-word pots count.
  return /^(from|to) eur\b/i.test(d) || /^to pocket\b/i.test(d) || /^pocket (withdrawal|deposit|transfer)/i.test(d) || /^from [a-z&]+$/i.test(d);
}

/* ------------------------------------------------------------------ *
 * Suggesting a budget line
 * ------------------------------------------------------------------ */

/** 'Albert Heijn 1403 AMSTERDAM' → 'albert heijn'; used as the key for learned rules. */
export function payeeKey(payee: string): string {
  return payee
    .toLowerCase()
    .replace(/^(payment from|transfer to|transfer from|to|from|naar|van)\s+/, '')
    .replace(/\s+via\s+.*$/, '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[0-9]+/g, ' ')
    .replace(/[^a-zà-ÿ&' ]+/g, ' ')
    .replace(/\b(b\.?v|n\.?v|amsterdam|utrecht|rotterdam|den haag|nl|eur|via|sumup|zettle|ccv|pay\.nl)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 3)
    .join(' ');
}

/**
 * Common Dutch merchants → line ids from the standard plan. Only used if that line exists.
 * Order matters: the first match wins (KPN Mobiel before KPN, Spar delivery before take-away).
 */
const BUILTIN: [RegExp, string][] = [
  [/albert heijn|\bah\b|jumbo|lidl|aldi|\bplus\b|dirk|picnic|crisp|vomar|hoogvliet|spar\b|ekoplaza|dekamarkt|keurslager|vlees & vega/, 'food'],
  [/thuisbezorgd|takeaway\.com|uber ?eats|deliveroo|domino|mcdonald|burger king|kfc|febo|starbucks|restaurant|bistro|grill|cafe|caf[eé]|\bbar\b|brewing/, 'eatingout'],
  [/kruidvat|etos|da drogist|trekpleister|douglas/, 'toiletries'],
  [/\bns\b|nederlandse spoorwegen|ns groep|ov[- ]?chip|ovpay|\bgvb\b|\bret\b|\bhtm\b|arriva|connexxion|qbuzz|swapfiets|9292/, 'ov'],
  [/vattenfall|stadswarmte|eneco warmte/, 'heating'],
  [/greenchoice|essent|vandebron|budget ?energie|eneco|energiedirect/, 'electricity'],
  [/waternet|\bagv\b|waterschap|vitens|evides|pwn\b/, 'water'],
  [/unive|univé/, 'insurance'],
  [/kpn ?-? ?mobiel|t-mobile|vodafone|lebara|simyo|\bben\b/, 'mobile'],
  [/ziggo|\bkpn\b|odido|delta fiber|youfone/, 'internet'],
  [/zilveren kruis|\bcz\b|\bvgz\b|menzis|ohra|dsw\b/, 'medical'],
  [/basic[- ]?fit|anytime fitness|trainmore|health ?club|\bgym\b/, 'gym'],
  [/american express|\bamex\b|creditcard|icscards|\bics\b/, 'debt'],
  [/investment portfolio|\binvest|degiro|meesman|brand new day|trade republic|bux\b/, 'savings'],
  [/netflix/, 'netflix'],
  [/anthropic|claude\.ai/, 'claude'],
  [/google ?(one|storage|drive)/, 'gdrive'],
  [/youtube/, 'youtube'],
  [/twitch/, 'twitch'],
  // Budgets with one line per kind of subscription (the sample budget's "Streaming", "Cloud storage").
  [/netflix|youtube|spotify|disney|videoland|hbo|max\.com|twitch/, 'streaming'],
  [/google ?(one|storage|drive)|icloud|dropbox|onedrive/, 'cloud'],
];

export interface Suggestion {
  /** line id or income source id; undefined = no idea */
  target?: string;
  /** where the guess came from, shown as a quiet hint */
  why?: 'learned' | 'merchant' | 'name' | 'salary' | 'amount' | 'refund';
}

export function planForMonth(data: AppData, month: MonthKey): MonthPlan | undefined {
  return data.months[month] ?? data.months[previousPlanKey(data, month) ?? ''];
}

export function suggest(data: AppData, row: BankTxn): Suggestion {
  const month = monthKeyForDate(new Date(row.date), data.settings.paydayDay);
  const plan = planForMonth(data, month);
  if (!plan) return {};
  const lines = plan.groups.flatMap((g) => g.lines);
  const sources = plan.incomeSources;
  const exists = (id: string) => lines.some((l) => l.id === id) || sources.some((s) => s.id === id);
  const text = `${row.payee} ${row.description}`.toLowerCase();

  const learned = data.bank.rules[payeeKey(row.payee)];
  if (learned && exists(learned)) return { target: learned, why: 'learned' };

  if (row.amount > 0) {
    const firstWord = (n: string) => n.toLowerCase().match(/[a-zà-ÿ]{3,}/)?.[0];
    const named = sources.find((s) => { const w = firstWord(s.name); return !!w && new RegExp(`\\b${w}\\b`).test(text); });
    if (named) return { target: named.id, why: 'name' };
    if (/salaris|salary|loon|payroll|wages/.test(text)) {
      const sal = sources.find((s) => /salar|loon/i.test(s.name)) ?? sources[0];
      if (sal) return { target: sal.id, why: 'salary' };
    }
    // A large payment close to a planned source (e.g. salary paid via a transfer service, within 3%) is that source.
    if (row.amount >= 500) {
      const near = sources.filter((s) => s.plan > 0 && Math.abs(s.plan - row.amount) / s.plan <= 0.03);
      if (near.length === 1) return { target: near[0].id, why: 'amount' };
    }
    // Money back from a shop is a refund on that line (it lowers what you spent there).
    for (const [re, id] of BUILTIN) if (re.test(text) && lines.some((l) => l.id === id)) return { target: id, why: 'refund' };
    // Anything else coming in (a person, an unknown payer) is left for you to place: no blind guess.
    return {};
  }

  // Local taxes (water board, municipality) go to a tax line when the plan has one ("Water Tax").
  if (/\bagv\b|waterschap|belasting|gemeente\b/.test(text)) {
    const tax = lines.find((l) => /tax|belasting/i.test(l.name));
    if (tax) return { target: tax.id, why: 'name' };
  }
  for (const [re, id] of BUILTIN) if (re.test(text) && exists(id)) return { target: id, why: 'merchant' };
  // A bigger payment for exactly a line's planned amount (rent, insurance, gym) is almost certainly that line.
  // Not for small round sums or payments to people: "Transfer to SAM €20" is not a €20 subscription.
  const spend = -row.amount;
  const toPerson = /^transfer to\b|tikkie|betaalverzoek/i.test(text);
  if (spend >= 50 && !toPerson) {
    const same = lines.filter((l) => Math.abs(l.plan - spend) < 0.005);
    if (same.length === 1) return { target: same[0].id, why: 'amount' };
  }
  const byName = lines.find((l) => l.name.length > 3 && text.includes(l.name.toLowerCase()));
  if (byName) return { target: byName.id, why: 'name' };
  return {};
}

/* ------------------------------------------------------------------ *
 * Turning a reviewed row into budget data
 * ------------------------------------------------------------------ */

export type AcceptItem = { bankId: string; create?: Txn; linkTxnId?: string; linkAmount?: number; learn?: [string, string] };

/**
 * Builds what accepting `row` onto `target` does. If you already logged the same amount on that
 * line by hand (e.g. a quick add) within 4 days, the bank row is linked to it instead of
 * creating a second entry: that is the reconciliation.
 */
export function acceptItem(data: AppData, row: BankTxn, target: string, taken: Set<string>): AcceptItem {
  const month = monthKeyForDate(new Date(row.date), data.settings.paydayDay);
  const plan = planForMonth(data, month);
  const isIncome = !!plan?.incomeSources.some((s) => s.id === target);
  // Spending is stored positive; a refund (money in on a spending line) becomes negative spending.
  const amount = isIncome ? row.amount : Math.round(-row.amount * 100) / 100;

  // What counts as "the same" entry:
  // - something you logged by hand: same amount, within 4 days;
  // - a figure from your budget sheets (dated at the start of the month) or a planned income
  //   payment: same month, within 2% (the sheet says €5.701, the bank €5.701,45).
  const close = (t: Txn) => {
    const fromSheet = t.note?.startsWith('From TODO');
    if (fromSheet || t.kind === 'income') return Math.abs(t.amount - amount) <= Math.max(0.005, Math.abs(amount) * 0.02);
    return Math.abs(t.amount - amount) < 0.005 && days(t.date, row.date) <= 4;
  };
  const match = data.txns.find((t) => !t.bankId && !taken.has(t.id) && t.lineId === target && t.month === month && close(t));
  const learn: [string, string] = [payeeKey(row.payee), target];

  if (match) {
    taken.add(match.id);
    // The bank amount is the real one; keep the old figure so Undo can put it back.
    return { bankId: row.id, linkTxnId: match.id, learn, ...(Math.abs(match.amount - amount) >= 0.005 ? { linkAmount: amount } : {}) };
  }
  return {
    bankId: row.id,
    learn,
    create: {
      id: uid(), month, lineId: target, amount, date: row.date, createdAt: Date.now(),
      note: row.payee, ...(isIncome ? { kind: 'income' as const } : {}),
    },
  };
}

/** Hand-entered transactions in a month that no bank row has confirmed yet. */
export function unreconciled(data: AppData, month: MonthKey): Txn[] {
  return data.txns.filter((t) => t.month === month && !t.bankId && !t.note?.startsWith('From TODO'));
}
