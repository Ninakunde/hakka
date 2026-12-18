// Fills a letter template with the details of a case. If anything required is missing,
// it returns the list of gaps instead of an incomplete letter.
import { find, faaDueDate, replyDueDate, type Case } from './case';
import { formatDate } from './dates';
import { t } from '../i18n/t';
import type { CommissionBench, LetterKind, RulesSnapshot } from './types';

export { PLACEHOLDERS } from './types';

/** Placeholders allowed to render as empty text. */
const OPTIONAL = new Set(['applicant_phone', 'fee_line', 'bpl_line']);

// Find the Information Commission office for a district, ignoring capitals and spaces.
export function benchForDistrict(district: string, benches: CommissionBench[]): CommissionBench | null {
  const d = district.trim().toLowerCase();
  if (!d) return null;
  return benches.find((b) => b.districts.some((x) => x.trim().toLowerCase() === d)) ?? null;
}

// Returns the finished text, or the names of the missing fields.
export function renderLetter(
  kind: LetterKind,
  c: Case,
  rules: RulesSnapshot,
  today: string,
): { ok: true; text: string } | { ok: false; missing: string[] } {
  const lang = c.letterLang;
  const tpl = rules.letters.find((l) => l.kind === kind && l.lang === lang);
  if (!tpl) return { ok: false, missing: ['letter_template'] };

  // Gather the past events that the letter may need to mention.
  const filed = find(c, 'filed');
  const reply = find(c, 'reply_received');
  const noReply = find(c, 'no_reply_marked');
  const fa = find(c, 'first_appeal_filed');
  const order = find(c, 'faa_order_received');
  const noOrder = find(c, 'faa_no_decision_marked');
  const bench = benchForDistrict(c.applicant.district, rules.benches);
  const fee = rules.fees.find((f) => f.id === kind);
  // BPL applicants pay nothing where the rules allow it.
  const exempt = !!fee && fee.bplExempt && c.applicant.isBpl;

  // A reprinted letter keeps the date it was filed with, so the copy matches the original.
  const sentAs = find(c, kind === 'rti_application' ? 'filed' : kind === 'first_appeal' ? 'first_appeal_filed' : 'second_appeal_filed');

  const replyDue = replyDueDate(c, rules);
  const faaDue = faaDueDate(c, rules);

  // The value for each placeholder. 'undefined' means missing; '' means deliberately blank.
  const v: Record<string, string | undefined> = {
    applicant_name: c.applicant.name.trim() || undefined,
    applicant_address: c.applicant.address.trim() || undefined,
    applicant_phone: c.applicant.phone?.trim() ?? '',
    office_name: c.authority.officeName.trim() || undefined,
    office_address: c.authority.address.trim() || undefined,
    // Number the questions, skipping blank lines.
    info_requested: c.infoRequested.filter((q) => q.trim()).map((q, i) => `${i + 1}. ${q.trim()}`).join('\n') || undefined,
    date_today: formatDate(sentAs?.date ?? today),
    filed_date: filed && formatDate(filed.date),
    filed_mode: filed?.mode && t(`letter.mode.${filed.mode}`, lang),
    // The date of the reply, or wording that says no reply came by the due date.
    reply_date: reply
      ? formatDate(reply.date)
      : noReply && replyDue
        ? t('letter.no_reply_by', lang, { date: formatDate(replyDue) })
        : undefined,
    first_appeal_date: fa && formatDate(fa.date),
    // The same for the first appeal decision.
    faa_order_date: order
      ? formatDate(order.date)
      : noOrder && faaDue
        ? t('letter.no_order_by', lang, { date: formatDate(faaDue) })
        : undefined,
    fee_line: fee && !exempt ? t('letter.fee_line', lang, { amount: fee.amountInr }) : '',
    bpl_line: exempt ? t('letter.bpl_line', lang) : '',
    bench_name: bench ? (lang === 'mr' ? bench.name.mr : bench.name.en) : undefined,
    bench_address: bench ? (lang === 'mr' ? bench.address.mr : bench.address.en) : undefined,
  };

  const missing: string[] = [];
  // Swap each {{placeholder}} for its value and note any that are missing.
  const text = tpl.body.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_m, key: string) => {
    const val = v[key];
    if (val === undefined || (val === '' && !OPTIONAL.has(key))) {
      if (!missing.includes(key)) missing.push(key);
      return '';
    }
    return val;
  });
  return missing.length ? { ok: false, missing } : { ok: true, text };
}
