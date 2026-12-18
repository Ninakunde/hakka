// Calendar dates as 'YYYY-MM-DD'. All arithmetic in UTC so the phone's timezone never shifts a day.
const DAY_MS = 86_400_000;

// Date text to milliseconds, at midnight UTC.
function toUtcMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

// Milliseconds back to date text.
function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// Move a date forward by n days (or back, if n is negative).
export function addDays(date: string, n: number): string {
  return fromUtcMs(toUtcMs(date) + n * DAY_MS);
}

/** Whole days from `from` to `to` (to - from). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Today's date in India (UTC+5:30), whatever the device timezone. */
export function todayIST(now: Date = new Date()): string {
  // 330 minutes is 5 hours 30 minutes.
  return fromUtcMs(now.getTime() + 330 * 60_000);
}

// True only for real dates: converting 2027-02-30 and back gives a different date, so it fails.
export const isDate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromUtcMs(toUtcMs(s)) === s;

/** '2027-01-02' → '02-01-2027' (Indian letter style). */
export function formatDate(date: string): string {
  const [y, m, d] = date.split('-');
  return `${d}-${m}-${y}`;
}
