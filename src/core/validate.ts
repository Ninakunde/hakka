// Checks the rules data before the app trusts it. Wrong data could mean a missed legal deadline,
// so anything incomplete is rejected, with a list of every problem found.
import {
  DEADLINE_RULE_IDS,
  FEE_IDS,
  LANGS,
  LETTER_KINDS,
  PLACEHOLDERS,
  type RulesSnapshot,
} from './types';

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Text must exist in both languages.
function checkLocalized(x: unknown, where: string, errors: string[]) {
  if (!isObj(x) || typeof x.en !== 'string' || typeof x.mr !== 'string') {
    errors.push(`${where}: must have en and mr text`);
    return;
  }
  if (x.en.trim() === '') errors.push(`${where}: English text is empty`);
  if (x.mr.trim() === '') errors.push(`${where}: Marathi text is empty`);
}

// Every legal fact must have an https source link and a checked date.
function checkSourced(x: Obj, where: string, errors: string[]) {
  if (typeof x.sourceUrl !== 'string' || !x.sourceUrl.startsWith('https://'))
    errors.push(`${where}: sourceUrl must start with https://`);
  if (typeof x.lastVerified !== 'string' || !DATE_RE.test(x.lastVerified))
    errors.push(`${where}: lastVerified must be YYYY-MM-DD`);
}

// Read a list. If it is not a list, record the error and carry on with an empty one.
function arr(x: Obj, key: string, errors: string[]): unknown[] {
  const v = x[key];
  if (!Array.isArray(v)) {
    errors.push(`snapshot: ${key} must be a list`);
    return [];
  }
  return v;
}

// Collects all errors instead of stopping at the first, so they can be fixed together.
export function validateSnapshot(
  x: unknown,
): { ok: true; snapshot: RulesSnapshot } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!isObj(x)) return { ok: false, errors: ['snapshot: not an object'] };
  if (typeof x.version !== 'number' || !Number.isInteger(x.version) || x.version < 0)
    errors.push('snapshot: version must be a non-negative integer');
  if (typeof x.publishedAt !== 'string') errors.push('snapshot: publishedAt must be a string');

  // Deadline rules
  const seenRules = new Set<string>();
  for (const r of arr(x, 'deadlineRules', errors)) {
    if (!isObj(r) || typeof r.id !== 'string') {
      errors.push('deadlineRules: item without id');
      continue;
    }
    const w = `deadlineRule ${r.id}`;
    seenRules.add(r.id);
    if (!DEADLINE_RULE_IDS.includes(r.id as never)) errors.push(`${w}: unknown rule id`);
    // Each rule needs a positive length in days or hours.
    const hasDays = typeof r.days === 'number' && r.days > 0;
    const hasHours = typeof r.hours === 'number' && r.hours > 0;
    if (!hasDays && !hasHours) errors.push(`${w}: needs days or hours`);
    checkLocalized(r.label, `${w} label`, errors);
    checkSourced(r, w, errors);
  }
  for (const id of DEADLINE_RULE_IDS) if (!seenRules.has(id)) errors.push(`deadlineRules: missing ${id}`);

  // Fees
  const seenFees = new Set<string>();
  for (const f of arr(x, 'fees', errors)) {
    if (!isObj(f) || typeof f.id !== 'string') {
      errors.push('fees: item without id');
      continue;
    }
    const w = `fee ${f.id}`;
    seenFees.add(f.id);
    if (!FEE_IDS.includes(f.id as never)) errors.push(`${w}: unknown fee id`);
    if (typeof f.amountInr !== 'number' || f.amountInr < 0) errors.push(`${w}: amountInr must be >= 0`);
    if (typeof f.bplExempt !== 'boolean') errors.push(`${w}: bplExempt must be true/false`);
    checkLocalized(f.howToPay, `${w} howToPay`, errors);
    checkSourced(f, w, errors);
  }
  for (const id of FEE_IDS) if (!seenFees.has(id)) errors.push(`fees: missing ${id}`);

  // Letters
  const seenLetters = new Set<string>();
  for (const l of arr(x, 'letters', errors)) {
    if (!isObj(l) || typeof l.kind !== 'string' || typeof l.lang !== 'string') {
      errors.push('letters: item without kind/lang');
      continue;
    }
    const w = `letter ${l.kind}/${l.lang}`;
    seenLetters.add(`${l.kind}/${l.lang}`);
    if (typeof l.body !== 'string' || l.body.trim() === '') {
      errors.push(`${w}: body is empty`);
    } else {
      // A misspelled placeholder would leave a gap in a real letter.
      for (const m of l.body.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)) {
        if (!PLACEHOLDERS.includes(m[1] as never)) errors.push(`${w}: unknown placeholder {{${m[1]}}}`);
      }
      // With the valid placeholders removed, any brace left over is a typing mistake.
      const rest = l.body.replace(/\{\{\s*([^}]+?)\s*\}\}/g, '');
      if (rest.includes('{') || rest.includes('}')) errors.push(`${w}: empty or unbalanced {{ }} braces`);
    }
    checkSourced(l, w, errors);
  }
  for (const k of LETTER_KINDS)
    for (const lang of LANGS) if (!seenLetters.has(`${k}/${lang}`)) errors.push(`letters: missing ${k}/${lang}`);

  // Benches
  // A district can belong to only one bench, or the second appeal could go to the wrong office.
  const districtOwner = new Map<string, string>();
  for (const b of arr(x, 'benches', errors)) {
    if (!isObj(b) || typeof b.id !== 'string') {
      errors.push('benches: item without id');
      continue;
    }
    const w = `bench ${b.id}`;
    checkLocalized(b.name, `${w} name`, errors);
    checkLocalized(b.address, `${w} address`, errors);
    checkSourced(b, w, errors);
    if (!Array.isArray(b.districts)) errors.push(`${w}: districts must be a list`);
    else
      for (const d of b.districts) {
        const prev = districtOwner.get(String(d));
        if (prev) errors.push(`${w}: district ${d} already belongs to bench ${prev}`);
        else districtOwner.set(String(d), b.id);
      }
  }

  // Problems
  for (const p of arr(x, 'problems', errors)) {
    if (!isObj(p) || typeof p.id !== 'string') {
      errors.push('problems: item without id');
      continue;
    }
    const w = `problem ${p.id}`;
    checkLocalized(p.name, `${w} name`, errors);
    checkLocalized(p.officeTypeHint, `${w} officeTypeHint`, errors);
    if (!Array.isArray(p.suggestedQuestions)) errors.push(`${w}: suggestedQuestions must be a list`);
    else p.suggestedQuestions.forEach((q, i) => checkLocalized(q, `${w} question ${i + 1}`, errors));
    if (p.guideUrl !== undefined && (typeof p.guideUrl !== 'string' || !p.guideUrl.startsWith('https://')))
      errors.push(`${w}: guideUrl must start with https://`);
    if (p.ngoNotes !== undefined) checkLocalized(p.ngoNotes, `${w} ngoNotes`, errors);
  }

  // Legal aid
  arr(x, 'legalAid', errors).forEach((a, i) => {
    const w = `legalAid ${i + 1}`;
    if (!isObj(a)) return errors.push(`${w}: not an object`);
    checkLocalized(a.name, `${w} name`, errors);
    if (typeof a.phone !== 'string' || a.phone.trim() === '') errors.push(`${w}: phone is empty`);
    checkSourced(a, w, errors);
  });

  return errors.length ? { ok: false, errors } : { ok: true, snapshot: x as unknown as RulesSnapshot };
}
