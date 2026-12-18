// Shared helpers for the screen tests.
import { render } from '@testing-library/preact';
import { App } from '../App';
import { memoryStore } from '../../core/store';
import { makeSnapshot } from '../../core/fixtures';
import { addEvent, type Case, type CaseEvent } from '../../core/case';
import type { RulesSnapshot } from '../../core/types';

// Stand-in for the browser's localStorage.
export function memStorage(init: Record<string, string> = {}): Storage {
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

// A case with these events already recorded.
export function withEvents(c: Case, ...evs: CaseEvent[]): Case {
  for (const e of evs) {
    const r = addEvent(c, e, '2027-12-31', makeSnapshot());
    if (!r.ok) throw new Error(r.error);
    c = r.case;
  }
  return c;
}

// Open the whole app at a given address, with fake rules and a fixed date.
export function renderApp(opts: { hash?: string; cases?: Case[]; lang?: 'en' | 'mr'; today?: string; rules?: RulesSnapshot; storage?: Storage } = {}) {
  location.hash = opts.hash ?? '#/';
  const store = memoryStore(opts.cases ?? []);
  const storage = opts.storage ?? memStorage({ 'hakka.lang': opts.lang ?? 'en' });
  const utils = render(<App deps={{ store, rules: opts.rules ?? makeSnapshot(), today: opts.today ?? '2027-01-20', storage }} />);
  return { ...utils, store, storage };
}
