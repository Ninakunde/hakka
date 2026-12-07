import en from './en.json';
import mr from './mr.json';
import type { Lang, Localized } from '../core/types';

const EN = en as Record<string, string>;
const MR = mr as Record<string, { text: string; reviewed: boolean }>;

function interpolate(s: string, vars?: Record<string, string | number>): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** Translate. Marathi missing → English; English missing → the key itself. */
export function t(key: string, lang: Lang, vars?: Record<string, string | number>): string {
  const s = (lang === 'mr' ? MR[key]?.text : undefined) ?? EN[key] ?? key;
  return interpolate(s, vars);
}

export function loc(l: Localized, lang: Lang): string {
  return (lang === 'mr' ? l.mr : l.en) || l.en;
}

export function hasUnreviewed(keys: string[], lang: Lang): boolean {
  if (lang !== 'mr') return false;
  return keys.some((k) => MR[k] && !MR[k].reviewed);
}

export const ALL_KEYS = Object.keys(EN);
export const __tables = { EN, MR };
