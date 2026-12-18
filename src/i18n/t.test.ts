// Tests for translation and its fallbacks.
import { __tables, hasUnreviewed, loc, t } from './t';

test('Marathi falls back to English, English falls back to key', () => {
  expect(t('letter.fee_line', 'en', { amount: 10 })).toBe('I have paid the fee of Rs. 10.');
  expect(t('no.such.key', 'mr')).toBe('no.such.key');
});

test('interpolation leaves unknown vars untouched', () => {
  expect(t('letter.no_reply_by', 'en', {})).toContain('{date}');
});

test('loc picks language with English fallback', () => {
  expect(loc({ en: 'a', mr: 'ब' }, 'mr')).toBe('ब');
  expect(loc({ en: 'a', mr: '' }, 'mr')).toBe('a');
});

test('hasUnreviewed only for Marathi with an unreviewed key', () => {
  expect(hasUnreviewed(['letter.fee_line'], 'mr')).toBe(true);
  expect(hasUnreviewed(['letter.fee_line'], 'en')).toBe(false);
});

test('every English key exists in Marathi', () => {
  const missing = Object.keys(__tables.EN).filter((k) => !__tables.MR[k]);
  expect(missing).toEqual([]);
});
