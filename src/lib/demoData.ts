import type { AppData, BankTxn, GroceryItem, Group, MonthKey, MonthPlan, Txn } from './types';
import { addMonths, cycleRange, monthKeyForDate, toISODate } from './cycle';
import { SWATCHES } from './seed';

/**
 * The public demo's budget: a made-up couple ("you" and Sam) sharing a flat, with three finished
 * months of spending, a month in progress, a bank inbox to review and a grocery plan. Everything is
 * invented and generated relative to today, so the demo always looks current. Numbers come from a
 * seeded generator, so the same day always shows the same budget.
 *
 * Line ids match the bank-suggestion rules in bankMatch.ts (food, eatingout, ov, streaming…).
 */

const SALARY = 3050;
const PARTNER = 'Sam';
/** Own (fake, NL00) accounts: payments between them are transfers, not spending. */
const MAIN_ACCOUNT = 'NL00BUNQ0000000001';
const SAVINGS_ACCOUNT = 'NL00BUNQ0000000002';

const L = (id: string, name: string, plan: number, fromSavings?: boolean) => ({ id, name, plan, ...(fromSavings ? { fromSavings } : {}) });

function demoGroups(month: MonthKey, current: MonthKey, older: boolean): Group[] {
  return [
    {
      id: 'housing', name: 'Housing', color: SWATCHES[0], dayToDay: false, split: 0.5,
      benchmark: { kind: 'maxShare', value: 0.35, label: '≤ 35%' },
      lines: [
        L('rent', 'Rent', 1800), L('internet', 'Internet', 45), L('electricity', 'Electricity', 85),
        L('heating', 'Heating', 70), L('water', 'Water', 22), L('insurance', 'Home insurance', 95),
      ],
    },
    {
      id: 'groceries', name: 'Groceries', color: SWATCHES[1], dayToDay: true, split: 0.5,
      lines: [
        L('food', 'Food', older ? 540 : 560), L('drinks', 'Drinks', 40), L('eatingout', 'Eating out & take-away', 140),
        L('toiletries', 'Toiletries', 50),
      ],
    },
    {
      id: 'setaside', name: 'Savings', color: SWATCHES[2], dayToDay: false,
      benchmark: { kind: 'minShare', value: 0.1, label: '≥ 10%' },
      lines: [L('savings', 'Investing', 500), L('emergency', 'Emergency fund', 250), L('holiday', 'Holiday fund', 200)],
    },
    {
      id: 'health', name: 'Health', color: SWATCHES[3], dayToDay: false,
      lines: [L('medical', 'Health insurance', 152), L('gym', 'Gym', 35)],
    },
    {
      id: 'misc', name: 'Personal', color: SWATCHES[4], dayToDay: true,
      lines: [
        L('clothing', 'Clothing', 90), L('gifts', 'Gifts', 50), L('hobbies', 'Hobbies', 45),
        // This month's big one-off is paid from savings, so it stays out of the salary totals.
        ...(month === current ? [L('laptop', 'New laptop', 899, true)] : []),
      ],
    },
    {
      id: 'subs', name: 'Subscriptions', color: SWATCHES[5], dayToDay: false,
      lines: [L('mobile', 'Mobile', 20), L('streaming', 'Streaming & music', 29), L('cloud', 'Cloud storage', 3)],
    },
    {
      id: 'transport', name: 'Transport', color: SWATCHES[6], dayToDay: true,
      lines: [L('ov', 'Public transport', 80), L('bike', 'Bike', 15)],
    },
  ];
}

/** Sam's part of the shared groups, which arrives as a transfer each month. */
const partnerShare = (groups: Group[]) =>
  groups.reduce((a, g) => a + g.lines.filter((l) => !l.fromSavings).reduce((s, l) => s + l.plan, 0) * (1 - (g.split ?? 1)), 0);

/** Small deterministic PRNG (mulberry32), seeded per month. */
function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353), (h = (h << 13) | (h >>> 19));
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    let t = (h ^= h >>> 16) >>> 0;
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** `n` amounts that add up to about `total`, each with a bit of spread. */
function spread(rand: () => number, n: number, total: number): number[] {
  const w = Array.from({ length: n }, () => 0.5 + rand());
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => cents((x / sum) * total));
}

const pick = <T,>(rand: () => number, xs: T[]) => xs[Math.floor(rand() * xs.length)];

const SHOPS = ['Albert Heijn', 'Jumbo', 'Lidl', 'Picnic', 'Albert Heijn', 'Dirk'];
const EATING = ['Thuisbezorgd', 'Pizza night', 'Lunch with friends', 'Ramen bar', 'Bistro', 'Burger place', 'Sushi take-away'];
const TOILETRIES = ['Kruidvat', 'Etos'];

/**
 * Builds the demo budget. Payday is chosen so today sits about two-thirds into the current period,
 * which keeps the month in progress well filled whatever day the demo is opened.
 */
export function demoData(today = new Date()): AppData {
  const paydayDay = ((today.getDate() - 19 + 56) % 28) + 1;
  const current = monthKeyForDate(today, paydayDay);
  const todayISO = toISODate(today);
  const months: Record<MonthKey, MonthPlan> = {};
  const txns: Txn[] = [];
  const bank: BankTxn[] = [];
  let seq = 0;

  for (let back = 3; back >= 0; back--) {
    const month = addMonths(current, -back);
    const groups = demoGroups(month, current, back >= 2);
    const share = cents(partnerShare(groups));
    months[month] = {
      incomeSources: [
        { id: 'inc-salary', name: 'Salary', plan: SALARY },
        { id: 'inc-partner', name: `${PARTNER}'s share`, plan: 0, auto: 'partner' },
      ],
      groups,
    };

    const rand = rng(`coster-demo-${month}`);
    const { start, days } = cycleRange(month, paydayDay);
    const dayISO = (d: number) => toISODate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + Math.min(d, days - 1)));
    const isCurrent = back === 0;
    // In the month in progress only what has happened by today is logged.
    const happened = (d: number) => !isCurrent || dayISO(d) <= todayISO;
    const add = (lineId: string, amount: number, d: number, note?: string, extra: Partial<Txn> = {}) => {
      if (!happened(d)) return undefined;
      const date = dayISO(d);
      const t: Txn = { id: `demo-${month}-${seq++}`, month, lineId, amount: cents(amount), date, createdAt: new Date(`${date}T12:00:00`).getTime() + seq, ...(note ? { note } : {}), ...extra };
      txns.push(t);
      return t;
    };

    // Money in. The month in progress has Sam's transfer waiting in the bank inbox instead.
    add('inc-salary', SALARY, 0, 'Salary', { kind: 'income' });
    if (!isCurrent) add('inc-partner', share, 1, `${PARTNER}: share of shared costs`, { kind: 'income' });

    // Fixed bills and set-asides, early in the period.
    add('rent', 1800, 0, 'Rent');
    add('savings', 500, 1, 'Monthly investment');
    add('emergency', 250, 1, 'To emergency fund');
    add('holiday', 200, 1, 'To holiday fund');
    add('insurance', 95, 2, 'Home insurance');
    add('medical', 152, 2, 'Health insurance');
    add('internet', 45, 3, 'Internet');
    add('gym', 35, 4, 'Gym membership');
    add('electricity', 85, 5, 'Electricity advance');
    add('heating', 70, 5, 'District heating');
    add('mobile', 20, 6, 'Mobile plan');
    add('water', 22, 8, 'Water');
    add('streaming', 17.99, 10, 'Netflix');
    add('streaming', 10.99, 14, 'Spotify');
    add('cloud', 2.99, 12, 'Google One');
    if (isCurrent) add('laptop', 899, 3, 'Coolblue: laptop');

    // Day-to-day spending: the older months run close to plan, last month a little loose.
    const loose = back === 1;
    const food = spread(rand, 11, (loose ? 1.04 : 0.95 + rand() * 0.06) * months[month].groups[1].lines[0].plan);
    food.forEach((amt, i) => add('food', amt, 1 + Math.floor((i * days) / 11 + rand() * 2), pick(rand, SHOPS)));
    spread(rand, 2, 36 + rand() * 8).forEach((amt, i) => add('drinks', amt, 6 + i * 12, i ? 'Wine shop' : 'Beer for the weekend'));
    const eat = spread(rand, loose ? 6 : 4, loose ? 168 : 104 + rand() * 30);
    eat.forEach((amt, i) => add('eatingout', amt, 3 + Math.floor((i * days) / eat.length), pick(rand, EATING)));
    spread(rand, 2, 42 + rand() * 12).forEach((amt, i) => add('toiletries', amt, 7 + i * 13, pick(rand, TOILETRIES)));
    spread(rand, 8, 70 + rand() * 12).forEach((amt, i) => add('ov', amt, 2 + Math.floor(i * 3.4), 'NS train'));
    if (back === 2) add('bike', 24.5, 17, 'Bike repair');
    if (loose) { add('clothing', 89.95, 9, 'Winter jacket'); add('clothing', 52, 21, 'Running shoes'); }
    else add('clothing', 45 + Math.round(rand() * 30), 12, 'Clothes');
    add('gifts', 30 + Math.round(rand() * 20), 15, 'Birthday present');
    add('hobbies', 38.5, 11, 'Climbing gym');

    // Last month's coffees came in from the bank: matched rows show in Review › Matched.
    if (loose) {
      [4.2, 3.9, 4.6, 4.2, 4.4].forEach((amt, i) => {
        const t = add('eatingout', amt, 2 + i * 5, 'Coffee on the way to work');
        if (!t) return;
        const id = `demo-bank-${month}-${i}`;
        t.bankId = id;
        bank.push({ id, bank: 'bunq', account: MAIN_ACCOUNT, date: t.date, amount: -amt, payee: 'Starbucks Centraal', description: 'Card payment', status: 'matched', txnId: t.id, link: 'created' });
      });
    }

    // The month in progress: a few things logged by hand, and a fresh bank export waiting in Review.
    if (isCurrent) {
      // Today is well into the period (see paydayDay), so the last few days all fall inside it.
      const recent = (n: number) => toISODate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - n));
      // A spend logged by hand yesterday; the bank row for it reconciles with it instead of counting twice.
      const hand: Txn = { id: `demo-${month}-${seq++}`, month, lineId: 'food', amount: 23.1, date: recent(1), note: 'Jumbo', createdAt: new Date(`${recent(1)}T18:30:00`).getTime() };
      txns.push(hand);
      const row = (n: number, amount: number, payee: string, description: string, extra: Partial<BankTxn> = {}): BankTxn => ({
        id: `demo-bank-new-${n}`, bank: 'bunq', account: MAIN_ACCOUNT, date: recent(n % 4), amount, payee, description, status: 'new', ...extra,
      });
      bank.push(
        row(0, -34.85, 'Albert Heijn 1403 AMSTERDAM', 'Card payment'),
        row(1, -12.4, 'NS GROEP IZ NS REIZIGERS', 'OVpay trip'),
        row(2, -27.5, 'Thuisbezorgd.nl via Adyen', 'Order 4821'),
        row(3, share, `${PARTNER} de Vries`, 'Share of shared costs', { counterparty: 'NL00INGB0000000003' }),
        row(4, -8.47, 'Kruidvat 7123', 'Card payment'),
        row(5, -23.1, 'Jumbo Amsterdam', 'Card payment'),
        row(6, -19.99, 'bol.com', 'Order 1043-22'),
        row(7, -150, 'Transfer to savings', 'Holiday pot', { counterparty: SAVINGS_ACCOUNT, status: 'transfer' }),
      );
    }
  }

  return {
    version: 1,
    settings: { paydayDay, household: { adults: 2, partner: PARTNER } },
    months,
    txns,
    bank: { txns: bank, rules: { 'starbucks centraal': 'eatingout', picnic: 'food' }, ownAccounts: [MAIN_ACCOUNT, SAVINGS_ACCOUNT] },
    sandbox: { groceries: { items: GROCERIES, compareLineIds: ['food', 'toiletries'], targetLineId: 'food' } },
  };
}

const G = (id: string, name: string, qty: number, price: number, perWeek: number): GroceryItem => ({ id: `demo-g-${id}`, name, qty, price, perWeek });

/** A typical week's shop for two. */
const GROCERIES: GroceryItem[] = [
  G('veg', 'Vegetable box', 1, 14.5, 1),
  G('fruit', 'Fruit', 1, 6.5, 1),
  G('milk', 'Milk 1.5 L', 2, 1.45, 1),
  G('bread', 'Sourdough bread', 1, 3.29, 2),
  G('eggs', 'Eggs (10)', 1, 3.49, 1),
  G('yoghurt', 'Greek yoghurt', 2, 2.19, 1),
  G('cheese', 'Cheese', 1, 6.99, 0.5),
  G('chicken', 'Chicken thighs', 1, 6.79, 1),
  G('tofu', 'Tofu', 2, 2.39, 1),
  G('pasta', 'Pasta', 2, 1.29, 1),
  G('rice', 'Rice 1 kg', 1, 2.49, 0.5),
  G('coffee', 'Coffee beans', 1, 9.99, 0.5),
  G('oats', 'Oats', 1, 1.89, 0.5),
  G('snacks', 'Snacks', 1, 5, 1),
  G('salmon', 'Salmon fillets', 1, 8.99, 1),
  G('mince', 'Minced beef', 1, 5.49, 1),
  G('potatoes', 'Potatoes', 1, 2.99, 1),
  G('salad', 'Salad & herbs', 1, 3.5, 2),
  G('dips', 'Hummus & dips', 2, 1.99, 1),
  G('frozen', 'Frozen veg', 2, 2.29, 1),
  G('weekend', 'Weekend dinner in', 1, 18, 1),
  G('household', 'Cleaning & household', 1, 6, 1),
  G('soap', 'Shampoo & soap', 1, 4.5, 0.5),
];
