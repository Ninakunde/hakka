// Tests for the deferred minors from the Plan 1 review.
import { addEvent, type Case, type CaseEvent } from './case';
import { addDays } from './dates';
import { makeSnapshot, sampleCase } from './fixtures';
import { toIcs } from './ics';
import { renderLetter } from './letters';
import { checkPin, hasPin } from './pin';
import { cacheName } from './precache';
import { loadRules } from './snapshot';
import { validateSnapshot } from './validate';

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

test('reprinted RTI letter carries the filing date, not today', () => {
  const c = apply(sampleCase(), { type: 'filed', date: '2027-01-05', mode: 'post' });
  const r = renderLetter('rti_application', c, rules, '2027-01-20');
  expect(r.ok && r.text).toContain('Date 05-01-2027');
});

test('validator rejects empty and unbalanced placeholders', () => {
  const bad = (body: string) =>
    makeSnapshot({ letters: makeSnapshot().letters.map((l, i) => (i === 0 ? { ...l, body } : l)) });
  expect(validateSnapshot(bad('Hi {{}} there')).ok).toBe(false);
  expect(validateSnapshot(bad('Hi {{office_name} there')).ok).toBe(false);
  expect(validateSnapshot(bad('Hi office_name}} there')).ok).toBe(false);
  expect(validateSnapshot(bad('Hi {{office_name}} there')).ok).toBe(true);
});

test('a corrupt PIN record does not lock the user out', async () => {
  const m = new Map([['hakka.pin', 'not json']]);
  const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage;
  expect(hasPin(s)).toBe(false);
  expect(await checkPin('1234', s)).toBe(true);
});

test('calendar lines are folded at 75 octets and unfold to the original', () => {
  const title = 'पहिले अपील दाखल करण्याची शेवटची तारीख: आशा पाटील, पुणे जिल्हा';
  const ics = toIcs({ kind: 'first_appeal', due: '2027-02-10', fromDate: '2027-01-11', daysLeft: 5, status: 'due_soon', ruleId: 'first_appeal_window', ruleLastVerified: '2026-01-01' } as never, title, 'id-1');
  const enc = new TextEncoder();
  for (const line of ics.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75);
  expect(ics.replace(/\r\n /g, '')).toContain(`SUMMARY:${title.replace(/,/g, '\\,')}`);
});

test('addDays is unaffected by an IST process timezone', () => {
  const old = process.env.TZ;
  process.env.TZ = 'Asia/Kolkata';
  try {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  } finally {
    process.env.TZ = old;
  }
});

test('offline cache name changes when any file changes, so old files get deleted', () => {
  const a = cacheName([{ url: 'a.js', revision: null }, { url: 'index.html', revision: '1' }]);
  expect(cacheName([{ url: 'a.js', revision: null }, { url: 'index.html', revision: '1' }])).toBe(a);
  expect(cacheName([{ url: 'b.js', revision: null }, { url: 'index.html', revision: '1' }])).not.toBe(a);
  expect(cacheName([{ url: 'a.js', revision: null }, { url: 'index.html', revision: '2' }])).not.toBe(a);
  expect(a.startsWith('hakka-shell-')).toBe(true);
});

test('loadRules can skip the network for an instant first screen', async () => {
  const fetchFn = vi.fn();
  const r = await loadRules({ fetchFn: fetchFn as never, bundled: makeSnapshot(), skipNetwork: true });
  expect(fetchFn).not.toHaveBeenCalled();
  expect(r.source).toBe('bundled');
});
