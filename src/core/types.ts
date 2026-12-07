export type Lang = 'en' | 'mr';
export type Localized = { en: string; mr: string };
export type Sourced = { sourceUrl: string; lastVerified: string };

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
export type DeadlineRule = Sourced & { id: DeadlineRuleId; days?: number; hours?: number; label: Localized };

export type FeeId = 'rti_application' | 'first_appeal' | 'second_appeal';
export const FEE_IDS: readonly FeeId[] = ['rti_application', 'first_appeal', 'second_appeal'];
export type Fee = Sourced & { id: FeeId; amountInr: number; bplExempt: boolean; howToPay: Localized };

export type LetterKind = 'rti_application' | 'first_appeal' | 'second_appeal';
export const LETTER_KINDS: readonly LetterKind[] = ['rti_application', 'first_appeal', 'second_appeal'];
export const LANGS: readonly Lang[] = ['en', 'mr'];
export type LetterTemplate = Sourced & { kind: LetterKind; lang: Lang; body: string };

export type CommissionBench = Sourced & { id: string; name: Localized; address: Localized; districts: string[] };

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
