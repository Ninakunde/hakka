// Tests that bad rules data is rejected. Each one breaks a single thing in valid data.
import { validateSnapshot } from './validate';
import { makeSnapshot } from './fixtures';

// The list of errors, or an empty list if the data is valid.
const errs = (x: unknown) => {
  const r = validateSnapshot(x);
  return r.ok ? [] : r.errors;
};

test('accepts a minimal valid snapshot', () => {
  expect(validateSnapshot(makeSnapshot()).ok).toBe(true);
});

test('rejects non-https sourceUrl', () => {
  const s = makeSnapshot();
  s.fees[0].sourceUrl = 'http://x';
  expect(errs(s).join()).toMatch(/fee rti_application: sourceUrl/);
});

test('rejects lastVerified not YYYY-MM-DD', () => {
  const s = makeSnapshot();
  s.deadlineRules[0].lastVerified = '1/1/2026';
  expect(errs(s).join()).toMatch(/deadlineRule pio_reply: lastVerified/);
});

test('rejects a deadline rule with neither days nor hours', () => {
  const s = makeSnapshot();
  delete s.deadlineRules[0].days;
  expect(errs(s).join()).toMatch(/pio_reply: needs days or hours/);
});

test('rejects a snapshot missing any DeadlineRuleId or FeeId', () => {
  const s = makeSnapshot();
  s.deadlineRules = s.deadlineRules.filter((r) => r.id !== 'faa_decision');
  s.fees = s.fees.filter((f) => f.id !== 'second_appeal');
  const e = errs(s).join();
  expect(e).toMatch(/missing faa_decision/);
  expect(e).toMatch(/missing second_appeal/);
});

test('rejects a letter template missing for any LetterKind × Lang', () => {
  const s = makeSnapshot();
  s.letters = s.letters.filter((l) => !(l.kind === 'first_appeal' && l.lang === 'mr'));
  expect(errs(s).join()).toMatch(/missing first_appeal\/mr/);
});

test('rejects a letter body containing an unknown placeholder', () => {
  const s = makeSnapshot();
  s.letters[0].body += '{{favourite_colour}}';
  expect(errs(s).join()).toMatch(/unknown placeholder \{\{favourite_colour\}\}/);
});

test('rejects empty Marathi text in any Localized', () => {
  const s = makeSnapshot();
  s.problems[0].name.mr = '';
  expect(errs(s).join()).toMatch(/problem pension name: Marathi text is empty/);
});

test('rejects a district claimed by two benches', () => {
  const s = makeSnapshot();
  s.benches.push({ ...s.benches[0], id: 'b2' });
  expect(errs(s).join()).toMatch(/district Pune already belongs to bench b1/);
});
