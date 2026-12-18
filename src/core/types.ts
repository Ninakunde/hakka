// Shared data shapes for the rules data (deadlines, fees, letters, offices).
// Terms used across the code:
//   RTI  = Right to Information, the request for information sent to a government office.
//   PIO  = Public Information Officer, who must reply to the RTI.
//   APIO = Assistant PIO, who can accept an RTI and pass it on.
//   FAA  = First Appellate Authority, who decides the first appeal.
//   BPL  = Below Poverty Line; BPL applicants can be exempt from fees.
//   Bench = the Information Commission office that hears second appeals for a set of districts.
// English or Marathi.
export type Lang = 'en' | 'mr';
// Text held in both languages.
export type Localized = { en: string; mr: string };
// Every legal fact carries the official link it came from and the date it was last checked.
export type Sourced = { sourceUrl: string; lastVerified: string };

// Every deadline the app knows about. The list below repeats them so the validator can check none is missing.
export type DeadlineRuleId =
  | 'pio_reply'
  | 'pio_reply_via_apio'
  | 'pio_reply_life_liberty'
  | 'first_appeal_window'
  | 'faa_decision'
  | 'faa_decision_extended'
  | 'second_appeal_window';
export const DEADLINE_RULE_IDS: readonly DeadlineRuleId[] = [
  'pio_reply',
  'pio_reply_via_apio',
  'pio_reply_life_liberty',
  'first_appeal_window',
  'faa_decision',
  'faa_decision_extended',
  'second_appeal_window',
];
// Length of one deadline, in days or hours.
export type DeadlineRule = Sourced & { id: DeadlineRuleId; days?: number; hours?: number; label: Localized };

export type FeeId = 'rti_application' | 'first_appeal' | 'second_appeal';
export const FEE_IDS: readonly FeeId[] = ['rti_application', 'first_appeal', 'second_appeal'];
// One government fee, in rupees, and how to pay it.
export type Fee = Sourced & { id: FeeId; amountInr: number; bplExempt: boolean; howToPay: Localized };

// The three letters the app can write.
export type LetterKind = 'rti_application' | 'first_appeal' | 'second_appeal';
export const LETTER_KINDS: readonly LetterKind[] = ['rti_application', 'first_appeal', 'second_appeal'];
export const LANGS: readonly Lang[] = ['en', 'mr'];
// Letter text with {{placeholders}} that letters.ts fills in.
export type LetterTemplate = Sourced & { kind: LetterKind; lang: Lang; body: string };

// An Information Commission office and the districts it covers.
export type CommissionBench = Sourced & { id: string; name: Localized; address: Localized; districts: string[] };

// One kind of stuck benefit (for example a stopped pension), with ready-made questions to ask.
export type ProblemTemplate = {
  id: string;
  icon: string;
  name: Localized;
  officeTypeHint: Localized;
  suggestedQuestions: Localized[];
  guideUrl?: string;
  ngoNotes?: Localized;
};

export type LegalAid = Sourced & { name: Localized; phone: string };

// The full set of rules data. 'version' goes up by one each time it is published.
export type RulesSnapshot = {
  version: number;
  publishedAt: string;
  deadlineRules: DeadlineRule[];
  fees: Fee[];
  letters: LetterTemplate[];
  benches: CommissionBench[];
  problems: ProblemTemplate[];
  legalAid: LegalAid[];
};

/** Placeholders a letter template may use. Exactly these. */
export const PLACEHOLDERS = [
  'applicant_name',
  'applicant_address',
  'applicant_phone',
  'office_name',
  'office_address',
  'info_requested',
  'date_today',
  'filed_date',
  'filed_mode',
  'reply_date',
  'first_appeal_date',
  'faa_order_date',
  'fee_line',
  'bpl_line',
  'bench_name',
  'bench_address',
] as const;
