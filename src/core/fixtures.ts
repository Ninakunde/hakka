// TEST-ONLY fixture. All values are fake and must never be used as real rules.
import { newCase, type Case } from './case';
import { DEADLINE_RULE_IDS, FEE_IDS, LANGS, LETTER_KINDS, type RulesSnapshot } from './types';

// 'example.invalid' is an address that can never exist. The app shows a red warning when it sees it.
const src = { sourceUrl: 'https://example.invalid/test', lastVerified: '2026-01-01' };
// Make quick two-language text; the Marathi copy starts with म.
const L = (s: string) => ({ en: s, mr: `म-${s}` });

// Deliberately not the real legal periods.
const FAKE_DAYS: Record<string, { days?: number; hours?: number }> = {
  pio_reply: { days: 10 },
  pio_reply_via_apio: { days: 15 },
  pio_reply_life_liberty: { hours: 48 },
  first_appeal_window: { days: 20 },
  faa_decision: { days: 12 },
  faa_decision_extended: { days: 18 },
  second_appeal_window: { days: 40 },
};

const BODY: Record<string, string> = {
  rti_application:
    'To {{office_name}}, {{office_address}}\nFrom {{applicant_name}}, {{applicant_address}}\nDate {{date_today}}\nInformation:\n{{info_requested}}\n{{fee_line}}{{bpl_line}}',
  first_appeal:
    'First appeal. {{applicant_name}}. Filed {{filed_date}} by {{filed_mode}} to {{office_name}}. Reply {{reply_date}}.\n{{info_requested}}\n{{fee_line}}{{bpl_line}}',
  second_appeal:
    'To {{bench_name}}, {{bench_address}}. {{applicant_name}}. Filed {{filed_date}}. Appeal {{first_appeal_date}}. Order {{faa_order_date}}.\n{{fee_line}}{{bpl_line}}',
};

// A complete, valid set of fake rules. Pass 'over' to change parts of it.
export function makeSnapshot(over: Partial<RulesSnapshot> = {}): RulesSnapshot {
  return {
    version: 1,
    publishedAt: '2026-01-01',
    deadlineRules: DEADLINE_RULE_IDS.map((id) => ({ id, ...FAKE_DAYS[id], label: L(`rule ${id}`), ...src })),
    fees: FEE_IDS.map((id) => ({ id, amountInr: 7, bplExempt: true, howToPay: L('pay somehow'), ...src })),
    letters: LETTER_KINDS.flatMap((kind) =>
      LANGS.map((lang) => ({ kind, lang, body: (lang === 'mr' ? 'मराठी ' : '') + BODY[kind], ...src })),
    ),
    benches: [{ id: 'b1', name: L('Bench One'), address: L('Bench Street'), districts: ['Pune'], ...src }],
    problems: [
      {
        id: 'pension',
        icon: '👵',
        name: L('Pension stopped'),
        officeTypeHint: L('Tehsil office'),
        suggestedQuestions: [L('Why was it stopped?')],
      },
    ],
    legalAid: [{ name: L('Legal aid'), phone: '000', ...src }],
    ...over,
  };
}

// A made-up case for an invented person. Pass 'over' to change parts of it.
export function sampleCase(over: Partial<Case> = {}): Case {
  return {
    ...newCase(
      {
        problemId: 'pension',
        applicant: { name: 'Asha Patil', address: '1 Lane, Pune', district: 'Pune', isBpl: false },
        authority: { officeName: 'Tehsil Office', address: 'Main Rd' },
        infoRequested: ['Why was my pension stopped?'],
        letterLang: 'en',
        flags: { viaApio: false, lifeOrLiberty: false },
      },
      '2027-01-01',
    ),
    ...over,
  };
}

