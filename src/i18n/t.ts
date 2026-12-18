// Translation: looks up the app's English and Marathi text from en.json and mr.json.
import en from './en.json';
import mr from './mr.json';
import type { Lang, Localized } from '../core/types';

const EN = en as Record<string, string>;
// Each Marathi entry also records whether a person has proofread it.
const MR = mr as Record<string, { text: string; reviewed: boolean }>;

// Fill {name} style gaps in a string. Gaps with no value are left visible.
function interpolate(s: string, vars?: Record<string, string | number>): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** Translate. Marathi missing → English; English missing → the key itself. */
export function t(key: string, lang: Lang, vars?: Record<string, string | number>): string {
  const s = (lang === 'mr' ? MR[key]?.text : undefined) ?? EN[key] ?? key;
  return interpolate(s, vars);
}

// Pick the right language from text stored in the rules data; use English if Marathi is empty.
export function loc(l: Localized, lang: Lang): string {
  return (lang === 'mr' ? l.mr : l.en) || l.en;
}

// True if any of these strings is Marathi that nobody has proofread yet.
export function hasUnreviewed(keys: string[], lang: Lang): boolean {
  if (lang !== 'mr') return false;
  return keys.some((k) => MR[k] && !MR[k].reviewed);
}

export const ALL_KEYS = Object.keys(EN);
// Exposed for tests only.
export const __tables = { EN, MR };
