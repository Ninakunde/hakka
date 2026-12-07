import { computeDeadline, ruleDays, type Deadline } from './deadlines';
import { addDays } from './dates';
import type { DeadlineRule, DeadlineRuleId, Lang, RulesSnapshot } from './types';

export type EventType =
  | 'filed'
  | 'reply_received'
  | 'no_reply_marked'
  | 'first_appeal_filed'
  | 'faa_order_received'
  | 'faa_no_decision_marked'
  | 'second_appeal_filed'
  | 'closed';

export type CaseEvent = {
  type: EventType;
  date: string;
  mode?: 'post' | 'hand' | 'online';
  satisfied?: boolean;
  note?: string;
  photoIds?: string[];
};

export type Stage =
  | 'draft'
  | 'awaiting_reply'
  | 'reply_ok'
  | 'can_first_appeal'
  | 'awaiting_faa'
  | 'faa_ok'
  | 'can_second_appeal'
  | 'awaiting_commission'
  | 'closed';

export type Case = {
  id: string;
  createdAt: string;
  updatedAt: string;
  problemId: string;
  applicant: { name: string; address: string; district: string; phone?: string; isBpl: boolean };
  authority: { officeName: string; address: string };
  infoRequested: string[];
  letterLang: Lang;
  flags: { viaApio: boolean; lifeOrLiberty: boolean };
  rulesVersionAtFiling?: number;
  events: CaseEvent[];
};

export function newCase(init: Omit<Case, 'id' | 'createdAt' | 'updatedAt' | 'events'>, now: string): Case {
  return { ...init, id: crypto.randomUUID(), createdAt: now, updatedAt: now, events: [] };
}

export function currentStage(c: Case): Stage {
  const last = c.events[c.events.length - 1];
  if (!last) return 'draft';
  switch (last.type) {
    case 'filed':
      return 'awaiting_reply';
    case 'reply_received':
      return last.satisfied ? 'reply_ok' : 'can_first_appeal';
    case 'no_reply_marked':
      return 'can_first_appeal';
    case 'first_appeal_filed':
      return 'awaiting_faa';
    case 'faa_order_received':
      return last.satisfied ? 'faa_ok' : 'can_second_appeal';
    case 'faa_no_decision_marked':
      return 'can_second_appeal';
    case 'second_appeal_filed':
      return 'awaiting_commission';
    case 'closed':
      return 'closed';
  }
}

const ALLOWED: Record<Stage, EventType[]> = {
  draft: ['filed'],
  awaiting_reply: ['reply_received', 'no_reply_marked', 'closed'],
  reply_ok: ['closed'],
  can_first_appeal: ['first_appeal_filed', 'closed'],
  awaiting_faa: ['faa_order_received', 'faa_no_decision_marked', 'closed'],
  faa_ok: ['closed'],
  can_second_appeal: ['second_appeal_filed', 'closed'],
  awaiting_commission: ['closed'],
  closed: [],
};

export function allowedEvents(c: Case): EventType[] {
  return ALLOWED[currentStage(c)];
}

export function addEvent(
  c: Case,
  e: CaseEvent,
  today: string,
  rulesVersion: number,
): { ok: true; case: Case } | { ok: false; error: 'not_allowed' | 'before_previous' | 'in_future' } {
  if (!allowedEvents(c).includes(e.type)) return { ok: false, error: 'not_allowed' };
  if (e.date > today) return { ok: false, error: 'in_future' };
  const prev = c.events[c.events.length - 1];
  if (prev && e.date < prev.date) return { ok: false, error: 'before_previous' };
  const next: Case = { ...c, events: [...c.events, { ...e }], updatedAt: today };
  if (e.type === 'filed') next.rulesVersionAtFiling = rulesVersion;
  return { ok: true, case: next };
}

export const find = (c: Case, t: EventType) => c.events.find((e) => e.type === t);

function rule(rules: RulesSnapshot, id: DeadlineRuleId): DeadlineRule {
  const r = rules.deadlineRules.find((x) => x.id === id);
  if (!r) throw new Error(`rules snapshot missing ${id}`);
  return r;
}

export function replyRuleId(c: Case): DeadlineRuleId {
  if (c.flags.lifeOrLiberty) return 'pio_reply_life_liberty';
  if (c.flags.viaApio) return 'pio_reply_via_apio';
  return 'pio_reply';
}

/** The date the PIO's reply was due. */
export function replyDueDate(c: Case, rules: RulesSnapshot): string | null {
  const filed = find(c, 'filed');
  return filed ? addDays(filed.date, ruleDays(rule(rules, replyRuleId(c)))) : null;
}

/** The date the first appellate authority's decision was due. */
export function faaDueDate(c: Case, rules: RulesSnapshot): string | null {
  const fa = find(c, 'first_appeal_filed');
  return fa ? addDays(fa.date, ruleDays(rule(rules, 'faa_decision'))) : null;
}

export function nextDeadline(c: Case, rules: RulesSnapshot, today: string): Deadline | null {
  switch (currentStage(c)) {
    case 'awaiting_reply':
      return computeDeadline('reply', find(c, 'filed')!.date, rule(rules, replyRuleId(c)), today);
    case 'can_first_appeal': {
      const from = find(c, 'reply_received')?.date ?? replyDueDate(c, rules)!;
      return computeDeadline('first_appeal', from, rule(rules, 'first_appeal_window'), today);
    }
    case 'awaiting_faa':
      return computeDeadline('faa_decision', find(c, 'first_appeal_filed')!.date, rule(rules, 'faa_decision'), today);
    case 'can_second_appeal': {
      const from = find(c, 'faa_order_received')?.date ?? faaDueDate(c, rules)!;
      return computeDeadline('second_appeal', from, rule(rules, 'second_appeal_window'), today);
    }
    default:
      return null;
  }
}

export function rulesChangedSinceFiling(c: Case, rules: RulesSnapshot): boolean {
  return c.rulesVersionAtFiling !== undefined && c.rulesVersionAtFiling !== rules.version;
}

/** Cases ordered by how soon their next deadline is; cases with no deadline last. */
export function sortByDue(cases: Case[], rules: RulesSnapshot, today: string): { c: Case; d: Deadline | null }[] {
  return cases
    .map((c) => ({ c, d: nextDeadline(c, rules, today) }))
    .sort((a, b) => (a.d?.daysLeft ?? Infinity) - (b.d?.daysLeft ?? Infinity));
}
