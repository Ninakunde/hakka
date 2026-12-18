// Works out a due date from a start date and a rule, and how urgent it is.
import { addDays, daysBetween } from './dates';
import type { DeadlineRule, DeadlineRuleId } from './types';

export type DeadlineStatus = 'safe' | 'due_soon' | 'due_today' | 'overdue';
export type DeadlineKind = 'reply' | 'first_appeal' | 'faa_decision' | 'second_appeal';
// A calculated deadline. It keeps its start date and rule so the app can explain the answer.
export type Deadline = {
  kind: DeadlineKind;
  due: string;
  fromDate: string;
  ruleId: DeadlineRuleId;
  ruleLastVerified: string;
  status: DeadlineStatus;
  daysLeft: number;
};

// Seven days or fewer left counts as 'due soon'.
export const DUE_SOON_DAYS = 7;

export function statusFor(daysLeft: number): DeadlineStatus {
  if (daysLeft < 0) return 'overdue';
  if (daysLeft === 0) return 'due_today';
  if (daysLeft <= DUE_SOON_DAYS) return 'due_soon';
  return 'safe';
}

// Length of a rule in whole days. Hours are rounded up, because cases record dates and not times.
export function ruleDays(rule: DeadlineRule): number {
  if (rule.days) return rule.days;
  return Math.ceil((rule.hours ?? 0) / 24);
}

// daysLeft is negative once the due date has passed.
export function computeDeadline(kind: DeadlineKind, fromDate: string, rule: DeadlineRule, today: string): Deadline {
  const due = addDays(fromDate, ruleDays(rule));
  const daysLeft = daysBetween(today, due);
  return { kind, due, fromDate, ruleId: rule.id, ruleLastVerified: rule.lastVerified, status: statusFor(daysLeft), daysLeft };
}
