// Tests for date arithmetic and deadline calculation, including leap years and other time zones.
import { addDays, daysBetween, todayIST, isDate } from './dates';
import { computeDeadline, statusFor } from './deadlines';
import { makeSnapshot } from './fixtures';

test('addDays across month end, year end, leap day', () => {
  expect(addDays('2027-01-25', 10)).toBe('2027-02-04');
  expect(addDays('2026-12-25', 10)).toBe('2027-01-04');
  expect(addDays('2028-02-25', 5)).toBe('2028-03-01');
});

// 8 pm UTC on 31 December is already 1:30 am on 1 January in India.
test('todayIST at 2026-12-31T20:00:00Z returns 2027-01-01', () => {
  expect(todayIST(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01');
});

test('addDays gives the same result in a US timezone', () => {
  const old = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    expect(addDays('2027-03-13', 1)).toBe('2027-03-14');
    expect(daysBetween('2027-03-01', '2027-04-01')).toBe(31);
  } finally {
    process.env.TZ = old;
  }
});

test('isDate rejects impossible dates', () => {
  expect(isDate('2027-02-29')).toBe(false);
  expect(isDate('2028-02-29')).toBe(true);
  expect(isDate('27-1-1')).toBe(false);
});

test('statusFor thresholds', () => {
  expect(statusFor(-1)).toBe('overdue');
  expect(statusFor(0)).toBe('due_today');
  expect(statusFor(7)).toBe('due_soon');
  expect(statusFor(8)).toBe('safe');
});

const rules = makeSnapshot().deadlineRules;
const rule = (id: string) => rules.find((r) => r.id === id)!;

test('computeDeadline carries ruleId, fromDate and ruleLastVerified', () => {
  const d = computeDeadline('reply', '2027-01-01', rule('pio_reply'), '2027-01-05');
  expect(d).toMatchObject({ ruleId: 'pio_reply', fromDate: '2027-01-01', ruleLastVerified: '2026-01-01', due: '2027-01-11', daysLeft: 6, status: 'due_soon' });
});

test('hours rule: 48 hours from 2027-03-01 is due 2027-03-03', () => {
  expect(computeDeadline('reply', '2027-03-01', rule('pio_reply_life_liberty'), '2027-03-01').due).toBe('2027-03-03');
});
