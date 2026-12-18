// Tests for the stages of a case and the deadline shown at each one.
import { addEvent, allowedEvents, currentStage, newCase, nextDeadline, rulesChangedSinceFiling, type Case, type CaseEvent } from './case';
import { makeSnapshot, sampleCase } from './fixtures';

const rules = makeSnapshot(); // fake: reply 10d, apio 15d, life 48h, first appeal 20d, faa 12d, second 40d

// Add several events in turn; stop if any is refused.
function apply(c: Case, ...evs: CaseEvent[]): Case {
  for (const e of evs) {
    const r = addEvent(c, e, '2027-12-31', rules);
    if (!r.ok) throw new Error(r.error);
    c = r.case;
  }
  return c;
}

test('new case is draft; only filed allowed', () => {
  const c = sampleCase();
  expect(currentStage(c)).toBe('draft');
  expect(allowedEvents(c)).toEqual(['filed']);
});

test('full happy path walks every stage in order', () => {
  let c = sampleCase();
  const seen: string[] = [];
  const steps: CaseEvent[] = [
    { type: 'filed', date: '2027-01-02', mode: 'post' },
    { type: 'reply_received', date: '2027-01-10', satisfied: false },
    { type: 'first_appeal_filed', date: '2027-01-15' },
    { type: 'faa_order_received', date: '2027-01-25', satisfied: false },
    { type: 'second_appeal_filed', date: '2027-02-01' },
    { type: 'closed', date: '2027-03-01' },
  ];
  for (const s of steps) {
    c = apply(c, s);
    seen.push(currentStage(c));
  }
  expect(seen).toEqual(['awaiting_reply', 'can_first_appeal', 'awaiting_faa', 'can_second_appeal', 'awaiting_commission', 'closed']);
});

test('no reply path: first appeal window counts from reply due date', () => {
  const c = apply(sampleCase(), { type: 'filed', date: '2027-01-01' }, { type: 'no_reply_marked', date: '2027-01-20' });
  const d = nextDeadline(c, rules, '2027-01-20')!;
  expect(d.kind).toBe('first_appeal');
  expect(d.fromDate).toBe('2027-01-11'); // filed + 10
  expect(d.due).toBe('2027-01-31'); // + 20
});

test('viaApio uses pio_reply_via_apio; lifeOrLiberty overrides viaApio', () => {
  const filed: CaseEvent = { type: 'filed', date: '2027-01-01' };
  const apio = apply(sampleCase({ flags: { viaApio: true, lifeOrLiberty: false } }), filed);
  expect(nextDeadline(apio, rules, '2027-01-01')!.ruleId).toBe('pio_reply_via_apio');
  const life = apply(sampleCase({ flags: { viaApio: true, lifeOrLiberty: true } }), filed);
  expect(nextDeadline(life, rules, '2027-01-01')).toMatchObject({ ruleId: 'pio_reply_life_liberty', due: '2027-01-03' });
});

test('rejects event dated before previous event', () => {
  const c = apply(sampleCase(), { type: 'filed', date: '2027-01-10' });
  expect(addEvent(c, { type: 'no_reply_marked', date: '2027-01-05' }, '2027-02-01', rules)).toEqual({ ok: false, error: 'before_previous' });
});

test('rejects event dated after today', () => {
  expect(addEvent(sampleCase(), { type: 'filed', date: '2027-02-02' }, '2027-02-01', rules)).toEqual({ ok: false, error: 'in_future' });
});

test('rejects second_appeal_filed while awaiting_reply', () => {
  const c = apply(sampleCase(), { type: 'filed', date: '2027-01-01' });
  expect(addEvent(c, { type: 'second_appeal_filed', date: '2027-01-02' }, '2027-02-01', rules)).toEqual({ ok: false, error: 'not_allowed' });
});

test('rulesChangedSinceFiling true when snapshot version differs', () => {
  const c = apply(sampleCase(), { type: 'filed', date: '2027-01-01' });
  expect(rulesChangedSinceFiling(c, rules)).toBe(false);
  expect(rulesChangedSinceFiling(c, makeSnapshot({ version: 2 }))).toBe(true);
});

test('addEvent does not mutate the input case', () => {
  const c = sampleCase();
  addEvent(c, { type: 'filed', date: '2027-01-01' }, '2027-01-01', rules);
  expect(c.events).toHaveLength(0);
});
