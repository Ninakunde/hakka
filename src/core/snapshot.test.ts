// Tests for choosing between the website, saved and built-in copies of the rules.
import { CACHE_KEY, isPlaceholder, loadRules } from './snapshot';
import { makeSnapshot } from './fixtures';

// Stand-in for the browser's localStorage.
function memStorage(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}
// Fake networks: one that answers with the given data, one that is offline.
const okFetch = (body: unknown) => (async () => new Response(JSON.stringify(body))) as unknown as typeof fetch;
const failFetch = (async () => {
  throw new Error('offline');
}) as unknown as typeof fetch;

test('network wins when valid and newer; cache written', async () => {
  const storage = memStorage();
  const r = await loadRules({ fetchFn: okFetch(makeSnapshot({ version: 5 })), storage, bundled: makeSnapshot({ version: 1 }) });
  expect(r.source).toBe('network');
  expect(JSON.parse(storage.getItem(CACHE_KEY)!).version).toBe(5);
});

test('offline uses cache', async () => {
  const storage = memStorage({ [CACHE_KEY]: JSON.stringify(makeSnapshot({ version: 3 })) });
  const r = await loadRules({ fetchFn: failFetch, storage, bundled: makeSnapshot({ version: 1 }) });
  expect(r).toMatchObject({ source: 'cache', rules: { version: 3 } });
});

test('corrupt cache ignored, bundled used', async () => {
  const storage = memStorage({ [CACHE_KEY]: '{not json' });
  const r = await loadRules({ fetchFn: failFetch, storage, bundled: makeSnapshot({ version: 1 }) });
  expect(r.source).toBe('bundled');
});

test('never picks a lower version than bundled', async () => {
  const storage = memStorage({ [CACHE_KEY]: JSON.stringify(makeSnapshot({ version: 2 })) });
  const r = await loadRules({ fetchFn: okFetch(makeSnapshot({ version: 1 })), storage, bundled: makeSnapshot({ version: 4 }) });
  expect(r).toMatchObject({ source: 'bundled', rules: { version: 4 } });
});

test('invalid network snapshot ignored', async () => {
  const r = await loadRules({ fetchFn: okFetch({ version: 99 }), storage: memStorage(), bundled: makeSnapshot({ version: 1 }) });
  expect(r.source).toBe('bundled');
});

test('isPlaceholder detects example.invalid sources', () => {
  expect(isPlaceholder(makeSnapshot())).toBe(true);
  const real = makeSnapshot();
  for (const list of [real.deadlineRules, real.fees, real.letters, real.benches, real.legalAid])
    for (const x of list) x.sourceUrl = 'https://maharashtra.gov.in/x';
  expect(isPlaceholder(real)).toBe(false);
});
