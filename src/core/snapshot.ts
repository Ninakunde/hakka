// Loads the rules data from three places: the website, the copy saved earlier, and the copy built into the app.
import { validateSnapshot } from './validate';
import type { RulesSnapshot } from './types';
import bundledJson from '../data/bundled-rules.json';

export const RULES_URL = '/data/rules.json';
export const CACHE_KEY = 'hakka.rules';
// Stop waiting after 5 seconds on a poor connection.
const TIMEOUT_MS = 5000;

export type LoadedRules = { rules: RulesSnapshot; source: 'network' | 'cache' | 'bundled' };

// Return the data only if it passes every check.
function parseValid(x: unknown): RulesSnapshot | null {
  const r = validateSnapshot(x);
  return r.ok ? r.snapshot : null;
}

// Any failure (offline, slow, bad data) returns null so another copy is used.
async function fromNetwork(fetchFn: typeof fetch): Promise<RulesSnapshot | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchFn(RULES_URL, { signal: ctl.signal, cache: 'no-cache' });
    if (!res.ok) return null;
    return parseValid(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// The copy saved on an earlier visit. A damaged one is ignored.
function fromCache(storage: Storage | undefined): RulesSnapshot | null {
  try {
    const raw = storage?.getItem(CACHE_KEY);
    return raw ? parseValid(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Highest valid version wins among network, cache and the copy bundled with the app. */
export async function loadRules(
  deps: { fetchFn?: typeof fetch; storage?: Storage; bundled?: RulesSnapshot; skipNetwork?: boolean } = {},
): Promise<LoadedRules> {
  // Tests pass in their own versions of these; the real app uses the browser's.
  const fetchFn = deps.fetchFn ?? fetch.bind(globalThis);
  const storage = deps.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const bundled = parseValid(deps.bundled ?? bundledJson);
  if (!bundled) throw new Error('bundled rules snapshot is invalid');

  const candidates: LoadedRules[] = [{ rules: bundled, source: 'bundled' }];
  const cached = fromCache(storage);
  if (cached) candidates.push({ rules: cached, source: 'cache' });
  const net = deps.skipNetwork ? null : await fromNetwork(fetchFn);
  if (net) candidates.push({ rules: net, source: 'network' });

  // Highest version always wins, so devices never move backwards. ROLLBACK RULE (binding for the admin editor,
  // Plan 2): rolling back republishes the old content as a NEW, higher version number.
  // Prefer network, then cache, then bundled when versions tie.
  const best = candidates.reduce((a, b) => (b.rules.version >= a.rules.version ? b : a));
  // Save the newer rules for next time.
  if (net && best.source === 'network') {
    try {
      storage?.setItem(CACHE_KEY, JSON.stringify(net));
    } catch {
      /* storage full: keep going with in-memory rules */
    }
  }
  return best;
}

/** True when the rules still contain placeholder (fake) data. */
export function isPlaceholder(rules: RulesSnapshot): boolean {
  const urls = [
    ...rules.deadlineRules, ...rules.fees, ...rules.letters, ...rules.benches, ...rules.legalAid,
  ].map((x) => x.sourceUrl);
  return urls.some((u) => {
    try {
      return new URL(u).hostname.endsWith('example.invalid');
    } catch {
      return true;
    }
  });
}
