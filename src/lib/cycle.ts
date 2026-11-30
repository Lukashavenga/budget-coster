import type { MonthKey } from './types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const DAY_MS = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');
const daysInMonth = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate();

export function parseKey(key: MonthKey): { y: number; m0: number } {
  const [y, m] = key.split('-').map(Number);
  return { y, m0: m - 1 };
}

export function makeKey(y: number, m0: number): MonthKey {
  const d = new Date(y, m0, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function addMonths(key: MonthKey, n: number): MonthKey {
  const { y, m0 } = parseKey(key);
  return makeKey(y, m0 + n);
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Payday clamped to the month's length (payday 31 in February → 28/29). */
function paydayIn(y: number, m0: number, payday: number) {
  return Math.min(payday, daysInMonth(y, m0));
}

export function cycleRange(key: MonthKey, payday: number): { start: Date; end: Date; days: number } {
  const { y, m0 } = parseKey(key);
  let start: Date;
  let end: Date;
  if (payday <= 1) {
    start = new Date(y, m0, 1);
    end = new Date(y, m0, daysInMonth(y, m0));
  } else {
    const prev = new Date(y, m0 - 1, 1);
    start = new Date(prev.getFullYear(), prev.getMonth(), paydayIn(prev.getFullYear(), prev.getMonth(), payday));
    end = new Date(y, m0, paydayIn(y, m0, payday) - 1);
  }
  const days = Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
  return { start, end, days };
}

export function monthKeyForDate(date: Date, payday: number): MonthKey {
  const y = date.getFullYear();
  const m0 = date.getMonth();
  if (payday <= 1) return makeKey(y, m0);
  return date.getDate() >= paydayIn(y, m0, payday) ? makeKey(y, m0 + 1) : makeKey(y, m0);
}

export function monthLabel(key: MonthKey): { month: string; year: number } {
  const { y, m0 } = parseKey(key);
  return { month: MONTHS[m0], year: y };
}

export function shortDate(d: Date): string {
  return `${d.getDate()} ${SHORT[d.getMonth()]}`;
}

export function niceDate(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

export function dayStamp(d: Date): string {
  return `${DAYS[d.getDay()]} ${d.getDate()} ${SHORT[d.getMonth()]}`;
}

/** Where `today` sits in the cycle: day N of total, and days remaining including today. Null if outside. */
export function cycleProgress(key: MonthKey, payday: number, today = new Date()) {
  const { start, end, days } = cycleRange(key, payday);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (t < start || t > end) return null;
  const day = Math.round((t.getTime() - start.getTime()) / DAY_MS) + 1;
  return { day, days, left: days - day + 1 };
}
