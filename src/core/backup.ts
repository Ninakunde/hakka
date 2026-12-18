// Save all cases to a file, and bring them back from one.
import { validSequence, type Case, type CaseEvent, type EventType } from './case';
import { daysBetween, isDate } from './dates';
import type { CaseStore } from './store';

// 'format' and 'version' let the app recognise its own files.
export type BackupFile = { format: 'hakka-cases'; version: 1; exportedAt: string; cases: Case[] };

const EVENT_TYPES: EventType[] = [
  'filed',
  'reply_received',
  'no_reply_marked',
  'first_appeal_filed',
  'faa_order_received',
  'faa_no_decision_marked',
  'second_appeal_filed',
  'closed',
];

const MODES = ['post', 'hand', 'online'];

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Shape check for a case read from an untrusted backup file. */
export function isCase(x: unknown): x is Case {
  if (!isObj(x)) return false;
  const a = x.applicant, au = x.authority, f = x.flags;
  return (
    typeof x.id === 'string' && x.id.length > 0 &&
    typeof x.createdAt === 'string' && typeof x.updatedAt === 'string' &&
    typeof x.problemId === 'string' &&
    isObj(a) && typeof a.name === 'string' && typeof a.address === 'string' &&
    typeof a.district === 'string' && typeof a.isBpl === 'boolean' &&
    (a.phone === undefined || typeof a.phone === 'string') &&
    isObj(au) && typeof au.officeName === 'string' && typeof au.address === 'string' &&
    Array.isArray(x.infoRequested) && x.infoRequested.every((q) => typeof q === 'string') &&
    (x.letterLang === 'en' || x.letterLang === 'mr') &&
    isObj(f) && typeof f.viaApio === 'boolean' && typeof f.lifeOrLiberty === 'boolean' &&
    (x.rulesVersionAtFiling === undefined || Number.isInteger(x.rulesVersionAtFiling)) &&
    Array.isArray(x.events) &&
    x.events.every(
      (e) =>
        isObj(e) && EVENT_TYPES.includes(e.type as EventType) && isDate(e.date) &&
        (e.mode === undefined || MODES.includes(e.mode as string)) &&
        (e.satisfied === undefined || typeof e.satisfied === 'boolean') &&
        (e.note === undefined || typeof e.note === 'string') &&
        (e.photoIds === undefined || (Array.isArray(e.photoIds) && e.photoIds.every((p) => typeof p === 'string'))),
    ) &&
    validSequence(x.events as CaseEvent[])
  );
}

/** JSON text of all cases. Photos are not included in v1. */
export async function exportBackup(store: CaseStore, now: string): Promise<string> {
  const file: BackupFile = { format: 'hakka-cases', version: 1, exportedAt: now, cases: await store.list() };
  return JSON.stringify(file);
}

/** Merge a backup into the store. Never deletes; a newer local case is never overwritten. */
export async function importBackup(
  store: CaseStore,
  json: string,
): Promise<{ added: number; updated: number; skipped: number; errors: string[] }> {
  const res = { added: 0, updated: 0, skipped: 0, errors: [] as string[] };
  let data: unknown;
  try {
    // First check: is it readable at all?
    data = JSON.parse(json);
  } catch {
    res.errors.push('not_json');
    return res;
  }
  // Second check: is it a Hakka backup?
  if (!isObj(data) || data.format !== 'hakka-cases' || data.version !== 1 || !Array.isArray(data.cases)) {
    res.errors.push('not_hakka_backup');
    return res;
  }
  for (const c of data.cases) {
    // Skip damaged cases but keep the good ones.
    if (!isCase(c)) {
      res.skipped++;
      continue;
    }
    const local = await store.get(c.id);
    if (!local) {
      await store.put(c);
      res.added++;
    // Replace the local case only if the one in the file is newer, or is the same age with more events.
    } else if (c.updatedAt > local.updatedAt || (c.updatedAt === local.updatedAt && c.events.length > local.events.length)) {
      await store.put(c);
      res.updated++;
    } else {
      res.skipped++;
    }
  }
  return res;
}

// Remind the user after 30 days without a backup.
export const BACKUP_EVERY_DAYS = 30;

// No reminder if there is nothing to back up.
export function backupDue(lastBackupAt: string | null, caseCount: number, today: string): boolean {
  if (caseCount === 0) return false;
  if (!lastBackupAt) return true;
  return daysBetween(lastBackupAt, today) > BACKUP_EVERY_DAYS;
}
