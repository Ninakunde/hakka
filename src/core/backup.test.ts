// Tests for saving, backing up and restoring cases. The first line supplies a fake browser database.
import 'fake-indexeddb/auto';
import { idbStore, memoryStore } from './store';
import { backupDue, exportBackup, importBackup } from './backup';
import { sampleCase } from './fixtures';

test('idbStore round-trips a case and a photo blob', async () => {
  const s = idbStore();
  const c = sampleCase();
  await s.put(c);
  expect(await s.get(c.id)).toEqual(c);
  expect((await s.list()).map((x) => x.id)).toContain(c.id);
  const pid = await s.putPhoto(new Blob(['hello'], { type: 'text/plain' }));
  expect(await s.getPhoto(pid)).toBeDefined();
  await s.remove(c.id);
  expect(await s.get(c.id)).toBeUndefined();
});

test('export then import into empty store restores all cases', async () => {
  const a = memoryStore([sampleCase(), sampleCase()]);
  const json = await exportBackup(a, '2027-01-01');
  const b = memoryStore();
  expect(await importBackup(b, json)).toMatchObject({ added: 2, updated: 0, skipped: 0, errors: [] });
  expect(await b.list()).toHaveLength(2);
});

test('non-JSON import leaves existing cases untouched', async () => {
  const c = sampleCase();
  const s = memoryStore([c]);
  expect((await importBackup(s, 'not json at all')).errors).toEqual(['not_json']);
  expect(await s.list()).toEqual([c]);
});

test('JSON with wrong format is rejected; store untouched', async () => {
  const c = sampleCase();
  const s = memoryStore([c]);
  const r = await importBackup(s, JSON.stringify({ format: 'other', version: 1, cases: [] }));
  expect(r.errors).toEqual(['not_hakka_backup']);
  expect(await s.list()).toEqual([c]);
});

test('malformed cases are skipped, valid ones kept', async () => {
  const good = sampleCase();
  const json = JSON.stringify({ format: 'hakka-cases', version: 1, exportedAt: '2027-01-01', cases: [good, { id: 'x' }, 42] });
  const s = memoryStore();
  expect(await importBackup(s, json)).toMatchObject({ added: 1, skipped: 2 });
});

test('older incoming case does not overwrite newer local case', async () => {
  const local = sampleCase({ updatedAt: '2027-02-01' });
  const older = { ...local, updatedAt: '2027-01-15', applicant: { ...local.applicant, name: 'OLD' } };
  const s = memoryStore([local]);
  const json = JSON.stringify({ format: 'hakka-cases', version: 1, exportedAt: 'x', cases: [older] });
  expect(await importBackup(s, json)).toMatchObject({ added: 0, updated: 0, skipped: 1 });
  expect((await s.get(local.id))!.applicant.name).toBe('Asha Patil');
});

test('backupDue thresholds', () => {
  expect(backupDue(null, 0, '2027-01-01')).toBe(false);
  expect(backupDue(null, 1, '2027-01-01')).toBe(true);
  expect(backupDue('2027-01-01', 1, '2027-02-01')).toBe(true); // 31 days
  expect(backupDue('2027-01-01', 1, '2027-01-31')).toBe(false); // 30 days
});
