// Data shared by every screen: language, rules, cases, storage and today's date.
import { createContext, type ComponentChildren } from 'preact';
import { useCallback, useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { Case } from '../../core/case';
import { todayIST } from '../../core/dates';
import { loadRules, type LoadedRules } from '../../core/snapshot';
import type { CaseStore } from '../../core/store';
import type { Lang, Localized, RulesSnapshot } from '../../core/types';
import { hasUnreviewed, loc, t } from '../../i18n/t';

// What the app is given at the start. Tests pass fake rules, storage and dates.
export type AppDeps = { store: CaseStore; rules?: RulesSnapshot; today?: string; storage?: Storage };

// What any screen can read or call through useApp().
export type App = {
  lang: Lang;
  setLang(l: Lang): void;
  tr(key: string, vars?: Record<string, string | number>): string;
  lo(l: Localized): string;
  /** True if any string rendered so far on this screen is unreviewed Marathi. */
  screenUnreviewed(): boolean;
  loaded: LoadedRules | null;
  store: CaseStore;
  storage: Storage;
  cases: Case[];
  refresh(): Promise<void>;
  today: string;
  lastBackupAt: string | null;
  markBackedUp(): void;
};

const Ctx = createContext<App | null>(null);
// Names under which small settings are saved in the browser.
const LANG_KEY = 'hakka.lang';
const BACKUP_KEY = 'hakka.lastBackup';

export function AppProvider({ deps, children }: { deps: AppDeps; children: ComponentChildren }) {
  const storage = deps.storage ?? localStorage;
  // Marathi is the default.
  const [lang, setLangState] = useState<Lang>(storage.getItem(LANG_KEY) === 'en' ? 'en' : 'mr');
  const [loaded, setLoaded] = useState<LoadedRules | null>(deps.rules ? { rules: deps.rules, source: 'bundled' } : null);
  const [cases, setCases] = useState<Case[]>([]);
  const [lastBackupAt, setLastBackup] = useState<string | null>(storage.getItem(BACKUP_KEY));
  // Track the text keys used on this screen, so the app can say if any Marathi is not proofread.
  const used = useRef(new Set<string>());
  used.current = new Set();
  const today = deps.today ?? todayIST();

  useEffect(() => {
    if (deps.rules) return;
    // Show the app at once from the saved or bundled rules, then switch if the network has a newer version.
    loadRules({ skipNetwork: true }).then((first) => {
      setLoaded(first);
      loadRules().then((net) => net.rules.version > first.rules.version && setLoaded(net));
    });
  }, []);
  // Reload the case list from storage.
  const refresh = useCallback(async () => setCases(await deps.store.list()), [deps.store]);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const app: App = {
    lang,
    setLang(l) {
      storage.setItem(LANG_KEY, l);
      setLangState(l);
    },
    tr(key, vars) {
      used.current.add(key);
      return t(key, lang, vars);
    },
    lo: (l) => loc(l, lang),
    screenUnreviewed: () => hasUnreviewed([...used.current], lang),
    loaded,
    store: deps.store,
    storage,
    cases,
    refresh,
    today,
    lastBackupAt,
    markBackedUp() {
      storage.setItem(BACKUP_KEY, today);
      setLastBackup(today);
    },
  };
  return <Ctx.Provider value={app}>{children}</Ctx.Provider>;
}

// How a screen gets the shared data.
export function useApp(): App {
  const a = useContext(Ctx);
  if (!a) throw new Error('useApp outside AppProvider');
  return a;
}

/** Current hash route, e.g. '/case/abc'. */
export function useRoute(): [string, (to: string) => void] {
  const read = () => location.hash.replace(/^#/, '') || '/';
  const [path, setPath] = useState(read());
  useEffect(() => {
    const on = () => setPath(read());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return [path, (to) => {
    location.hash = to;
    setPath(to);
  }];
}

/** Starts a file download. Returns false if the browser could not create the file. */
export function download(filename: string, text: string, type: string): boolean {
  let url: string;
  try {
    url = URL.createObjectURL(new Blob([text], { type }));
  } catch {
    return false;
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Free the memory once the download has had time to start.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
