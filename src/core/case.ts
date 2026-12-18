// The life of one RTI case: what has happened, what stage it is at, and what is due next.
// Usual path: draft > filed > reply (or none) > first appeal > decision (or none) > second appeal > closed.
import { computeDeadline, ruleDays, type Deadline } from './deadlines';
import { addDays, isDate } from './dates';
import type { DeadlineRule, DeadlineRuleId, Lang, RulesSnapshot } from './types';

// Things the user can record. The '_marked' events mean the office did not respond in time.
export type EventType =
  | 'filed'
  | 'reply_received'
  | 'no_reply_marked'
  | 'first_appeal_filed'
  | 'faa_order_received'
  | 'faa_no_decision_marked'
  | 'second_appeal_filed'
  | 'closed';

// One recorded step. 'satisfied' is whether the reply or order solved the problem.
export type CaseEvent = {
  type: EventType;
  date: string;
  mode?: 'post' | 'hand' | 'online';
  satisfied?: boolean;
  note?: string;
  photoIds?: string[];
};

// Where the case stands. It is always worked out from the events and never stored.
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

// Everything saved about one person's case. It stays on this device.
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

// Start a case with a random id and no events.
export function newCase(init: Omit<Case, 'id' | 'createdAt' | 'updatedAt' | 'events'>, now: string, nowIso: string = new Date().toISOString()): Case {
  return { ...init, id: crypto.randomUUID(), createdAt: now, updatedAt: nowIso, events: [] };
}

// The last event decides the stage.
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

// Which events can come next at each stage. This stops steps being recorded out of order.
export const ALLOWED: Record<Stage, EventType[]> = {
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

// Reasons an event can be refused. The screen shows a message for each one.
export type AddEventError = 'not_allowed' | 'before_previous' | 'in_future' | 'bad_date' | 'too_early';

// Check an event, then return a new case that includes it. The original case is not changed.
export function addEvent(
  c: Case,
  e: CaseEvent,
  today: string,
  rules: RulesSnapshot,
  nowIso: string = new Date().toISOString(),
): { ok: true; case: Case } | { ok: false; error: AddEventError } {
  if (!allowedEvents(c).includes(e.type)) return { ok: false, error: 'not_allowed' };
  if (!isDate(e.date)) return { ok: false, error: 'bad_date' };
  if (e.date > today) return { ok: false, error: 'in_future' };
  const prev = c.events[c.events.length - 1];
  if (prev && e.date < prev.date) return { ok: false, error: 'before_previous' };
  // "No reply" / "no decision" only once the legal waiting period is over.
  if (e.type === 'no_reply_marked') {
    const due = replyDueDate(c, rules);
    if (due && e.date <= due) return { ok: false, error: 'too_early' };
  }
  if (e.type === 'faa_no_decision_marked') {
    const due = faaDueDate(c, rules);
    if (due && e.date <= due) return { ok: false, error: 'too_early' };
  }
  const next: Case = { ...c, events: [...c.events, { ...e }], updatedAt: nowIso };
  // Remember which rules applied at filing, so the app can warn if they change later.
  if (e.type === 'filed') next.rulesVersionAtFiling = rules.version;
  return { ok: true, case: next };
}

/** Remove the last recorded event (to fix a mistake). */
export function undoLastEvent(c: Case, nowIso: string = new Date().toISOString()): Case {
  const events = c.events.slice(0, -1);
  const next: Case = { ...c, events, updatedAt: nowIso };
  if (!events.some((e) => e.type === 'filed')) delete next.rulesVersionAtFiling;
  return next;
}

/** True if the events form a sequence the app could have produced (allowed order, valid ascending dates). */
export function validSequence(events: CaseEvent[]): boolean {
  // Replay the events one at a time from an empty case, checking each step.
  let c: Case = { events: [] } as unknown as Case;
  for (const e of events) {
    if (!isDate(e.date) || !ALLOWED[currentStage(c)].includes(e.type)) return false;
    const prev = c.events[c.events.length - 1];
    if (prev && e.date < prev.date) return false;
    c = { ...c, events: [...c.events, e] };
  }
  return true;
}

// The first event of a given type, if there is one.
export const find = (c: Case, t: EventType) => c.events.find((e) => e.type === t);

// Look up a deadline rule. The validator guarantees they all exist, so a missing one is a bug.
function rule(rules: RulesSnapshot, id: DeadlineRuleId): DeadlineRule {
  const r = rules.deadlineRules.find((x) => x.id === id);
  if (!r) throw new Error(`rules snapshot missing ${id}`);
  return r;
}

// Which reply deadline applies. Life or liberty is checked first because it overrides the others.
export function replyRuleId(c: Case): DeadlineRuleId {
  if (c.flags.lifeOrLiberty) return 'pio_reply_life_liberty';
  if (c.flags.viaApio) return 'pio_reply_via_apio';
  return 'pio_reply';
}

/** The date the PIO's reply was due. */
export function replyDueDate(c: Case, rules: RulesSnapshot): string | null {
  const filed = find(c, 'filed');
  return filed && isDate(filed.date) ? addDays(filed.date, ruleDays(rule(rules, replyRuleId(c)))) : null;
}

/** The date the first appellate authority's decision was due. */
export function faaDueDate(c: Case, rules: RulesSnapshot): string | null {
  const fa = find(c, 'first_appeal_filed');
  return fa && isDate(fa.date) ? addDays(fa.date, ruleDays(rule(rules, 'faa_decision'))) : null;
}

/**
 * The deadline that matters now. Once a waiting period has passed without the user recording
 * anything, the next appeal window is shown instead (counted from the missed due date).
 * Returns null rather than throwing on any inconsistent case.
 */
export function nextDeadline(c: Case, rules: RulesSnapshot, today: string): Deadline | null {
  if (!validSequence(c.events)) return null;
  switch (currentStage(c)) {
    case 'awaiting_reply': {
      const due = replyDueDate(c, rules)!;
      if (today > due) return computeDeadline('first_appeal', due, rule(rules, 'first_appeal_window'), today);
      return computeDeadline('reply', find(c, 'filed')!.date, rule(rules, replyRuleId(c)), today);
    }
    // Count from the actual reply, or from the missed due date if there was none.
    case 'can_first_appeal': {
      const from = find(c, 'reply_received')?.date ?? replyDueDate(c, rules);
      return from ? computeDeadline('first_appeal', from, rule(rules, 'first_appeal_window'), today) : null;
    }
    case 'awaiting_faa': {
      const due = faaDueDate(c, rules)!;
      if (today > due) return computeDeadline('second_appeal', due, rule(rules, 'second_appeal_window'), today);
      return computeDeadline('faa_decision', find(c, 'first_appeal_filed')!.date, rule(rules, 'faa_decision'), today);
    }
    // Same idea: count from the order, or from the date it was due.
    case 'can_second_appeal': {
      const from = find(c, 'faa_order_received')?.date ?? faaDueDate(c, rules);
      return from ? computeDeadline('second_appeal', from, rule(rules, 'second_appeal_window'), today) : null;
    }
    default:
      return null;
  }
}

// True if the rules data was updated after this case was filed.
export function rulesChangedSinceFiling(c: Case, rules: RulesSnapshot): boolean {
  return c.rulesVersionAtFiling !== undefined && c.rulesVersionAtFiling !== rules.version;
}

/** Cases ordered by how soon their next deadline is; cases with no deadline last. */
export function sortByDue(cases: Case[], rules: RulesSnapshot, today: string): { c: Case; d: Deadline | null }[] {
  return cases
    .map((c) => {
      let d: Deadline | null = null;
      // One damaged case must not stop the whole list from showing.
      try {
        d = nextDeadline(c, rules, today);
      } catch {
        d = null;
      }
      return { c, d };
    })
    .sort((a, b) => (a.d?.daysLeft ?? Infinity) - (b.d?.daysLeft ?? Infinity));
}
