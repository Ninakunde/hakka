// Tests for findings from the final whole-branch review (C1–C3, I1–I3, I6).
import { addEvent, nextDeadline, sortByDue, undoLastEvent, type Case, type CaseEvent } from './case';
import { isCase } from './backup';
import { precacheList } from './precache';
import { makeSnapshot, sampleCase } from './fixtures';

const rules = makeSnapshot(); // fake: reply 10d, first appeal 20d, faa 12d, second 40d

// Add several events in turn; stop if any is refused.
function apply(c: Case, ...evs: CaseEvent[]): Case {
  for (const e of evs) {
    const r = addEvent(c, e, '2027-12-31', rules);
    if (!r.ok) throw new Error(r.error);
    c = r.case;
  }
  return c;
}

test('C1: precache list has no duplicates and includes /', () => {
  const list = precacheList([{ url: 'icons/icon.svg' }, { url: '/icons/icon.svg' }, { url: 'index.html' }, { url: 'manifest.webmanifest' }, { url: 'manifest.webmanifest' }]);
  expect(list).toEqual(['/', '/icons/icon.svg', '/index.html', '/manifest.webmanifest']);
});

test('C2: empty or non-ISO event dates are rejected', () => {
  expect(addEvent(sampleCase(), { type: 'filed', date: '' }, '2027-01-10', rules)).toEqual({ ok: false, error: 'bad_date' });
  expect(addEvent(sampleCase(), { type: 'filed', date: '1/5/2027' }, '2027-01-10', rules)).toEqual({ ok: false, error: 'bad_date' });
});

test('C3: isCase rejects impossible event sequences, out-of-order dates and unknown modes', () => {
  const base = sampleCase();
  expect(isCase({ ...base, events: [{ type: 'no_reply_marked', date: '2027-01-01' }] })).toBe(false);
  expect(isCase({ ...base, events: [{ type: 'filed', date: '2027-01-05' }, { type: 'no_reply_marked', date: '2027-01-01' }] })).toBe(false);
  expect(isCase({ ...base, events: [{ type: 'filed', date: '2027-01-01', mode: 'pigeon' }] })).toBe(false);
  expect(isCase({ ...base, events: [{ type: 'reply_received', date: '2027-01-01', satisfied: 'yes' }] })).toBe(false);
  expect(isCase(apply(base, { type: 'filed', date: '2027-01-01', mode: 'post' }))).toBe(true);
});

test('C3: nextDeadline and sortByDue never throw on a broken case', () => {
  const broken = { ...sampleCase(), events: [{ type: 'no_reply_marked' as const, date: '2027-01-01' }] };
  const blank = { ...sampleCase(), events: [{ type: 'filed' as const, date: '' }] };
  expect(nextDeadline(broken, rules, '2027-01-10')).toBeNull();
  expect(nextDeadline(blank, rules, '2027-01-10')).toBeNull();
  expect(() => sortByDue([broken, blank, sampleCase()], rules, '2027-01-10')).not.toThrow();
});

test('I1: after the reply due date passes, the first-appeal deadline is shown', () => {
  const c = apply(sampleCase(), { type: 'filed', date: '2027-01-01', mode: 'post' });
  expect(nextDeadline(c, rules, '2027-01-11')).toMatchObject({ kind: 'reply', due: '2027-01-11' });
  expect(nextDeadline(c, rules, '2027-01-12')).toMatchObject({ kind: 'first_appeal', fromDate: '2027-01-11', due: '2027-01-31' });
});

test('I1: after the appeal decision due date passes, the second-appeal deadline is shown', () => {
  const c = apply(
    sampleCase(),
    { type: 'filed', date: '2027-01-01', mode: 'post' },
    { type: 'no_reply_marked', date: '2027-01-12' },
    { type: 'first_appeal_filed', date: '2027-01-13', mode: 'post' },
  );
  expect(nextDeadline(c, rules, '2027-01-26')).toMatchObject({ kind: 'second_appeal', fromDate: '2027-01-25', due: '2027-03-06' });
});

test('I2: "no reply" and "no decision" cannot be marked on or before the due date', () => {
  const filed = apply(sampleCase(), { type: 'filed', date: '2027-01-01', mode: 'post' });
  expect(addEvent(filed, { type: 'no_reply_marked', date: '2027-01-11' }, '2027-02-01', rules)).toEqual({ ok: false, error: 'too_early' });
  const fa = apply(filed, { type: 'no_reply_marked', date: '2027-01-12' }, { type: 'first_appeal_filed', date: '2027-01-13', mode: 'post' });
  expect(addEvent(fa, { type: 'faa_no_decision_marked', date: '2027-01-20' }, '2027-02-01', rules)).toEqual({ ok: false, error: 'too_early' });
  expect(addEvent(fa, { type: 'faa_no_decision_marked', date: '2027-01-26' }, '2027-02-01', rules).ok).toBe(true);
});

test('I3: undoLastEvent removes only the last event and updates updatedAt', () => {
  const c = apply(sampleCase(), { type: 'filed', date: '2027-01-01', mode: 'post' }, { type: 'reply_received', date: '2027-01-05', satisfied: true });
  const u = undoLastEvent(c, '2027-01-06T10:00:00.000Z');
  expect(u.events.map((e) => e.type)).toEqual(['filed']);
  expect(u.updatedAt).toBe('2027-01-06T10:00:00.000Z');
  expect(c.events).toHaveLength(2);
});

test('I6: addEvent stamps updatedAt with a full timestamp', () => {
  const r = addEvent(sampleCase(), { type: 'filed', date: '2027-01-01', mode: 'post' }, '2027-01-01', rules, '2027-01-01T08:30:00.000Z');
  expect(r.ok && r.case.updatedAt).toBe('2027-01-01T08:30:00.000Z');
});
