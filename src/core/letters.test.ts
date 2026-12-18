// Tests for letters, finding the right bench, and calendar files.
import { addEvent, type Case, type CaseEvent } from './case';
import { benchForDistrict, renderLetter } from './letters';
import { toIcs } from './ics';
import { makeSnapshot, sampleCase } from './fixtures';

const rules = makeSnapshot();

// Add several events in turn; stop if any is refused.
function apply(c: Case, ...evs: CaseEvent[]): Case {
  for (const e of evs) {
    const r = addEvent(c, e, '2027-12-31', rules);
    if (!r.ok) throw new Error(r.error);
    c = r.case;
  }
  return c;
}

test('renders RTI application with all placeholders filled and no {{', () => {
  const r = renderLetter('rti_application', sampleCase(), rules, '2027-01-02');
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.text).toContain('Asha Patil');
  expect(r.text).toContain('1. Why was my pension stopped?');
  expect(r.text).toContain('02-01-2027');
  expect(r.text).not.toContain('{{');
});

test('second appeal without a matching bench reports bench fields missing', () => {
  const c = apply(
    sampleCase({ applicant: { name: 'A', address: 'B', district: 'Nowhere', isBpl: false } }),
    { type: 'filed', date: '2027-01-01' },
    { type: 'no_reply_marked', date: '2027-01-12' },
    { type: 'first_appeal_filed', date: '2027-01-13' },
    { type: 'faa_no_decision_marked', date: '2027-01-30' },
  );
  const r = renderLetter('second_appeal', c, rules, '2027-02-01');
  expect(r).toEqual({ ok: false, missing: ['bench_name', 'bench_address'] });
});

test('first appeal before any reply event reports reply_date missing', () => {
  const c = apply(sampleCase(), { type: 'filed', date: '2027-01-01', mode: 'hand' });
  expect(renderLetter('first_appeal', c, rules, '2027-01-05')).toEqual({ ok: false, missing: ['reply_date'] });
});

test('first appeal after no reply uses the reply due date', () => {
  const c = apply(sampleCase(), { type: 'filed', date: '2027-01-01', mode: 'post' }, { type: 'no_reply_marked', date: '2027-01-12' });
  const r = renderLetter('first_appeal', c, rules, '2027-01-12');
  expect(r.ok && r.text).toContain('11-01-2027');
});

test('BPL applicant gets bpl_line, not fee amount', () => {
  const c = sampleCase({ applicant: { name: 'A', address: 'B', district: 'Pune', isBpl: true } });
  const r = renderLetter('rti_application', c, rules, '2027-01-02');
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.text).not.toMatch(/Rs\. ?7|₹ ?7/);
  expect(r.text).toMatch(/BPL/);
});

test('Marathi letter uses the Marathi template', () => {
  const r = renderLetter('rti_application', sampleCase({ letterLang: 'mr' }), rules, '2027-01-02');
  expect(r.ok && r.text.startsWith('मराठी')).toBe(true);
});

test('empty applicant name is reported missing', () => {
  const c = sampleCase({ applicant: { name: ' ', address: 'B', district: 'Pune', isBpl: false } });
  expect(renderLetter('rti_application', c, rules, '2027-01-02')).toEqual({ ok: false, missing: ['applicant_name'] });
});

test('benchForDistrict ignores case and spaces', () => {
  expect(benchForDistrict(' pune ', rules.benches)?.id).toBe('b1');
  expect(benchForDistrict('', rules.benches)).toBeNull();
});

test('toIcs has all-day start and an alarm', () => {
  const ics = toIcs(
    { kind: 'reply', due: '2027-02-04', fromDate: '2027-01-25', ruleId: 'pio_reply', ruleLastVerified: '2026-01-01', status: 'safe', daysLeft: 10 },
    'Reply due, pension case',
    'case-1-reply',
  );
  expect(ics).toContain('DTSTART;VALUE=DATE:20270204');
  expect(ics).toContain('BEGIN:VALARM');
  expect(ics).toContain(String.raw`SUMMARY:Reply due\, pension case`);
});
