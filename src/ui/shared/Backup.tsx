import { useState } from 'preact/hooks';
import { backupDue, exportBackup, importBackup } from '../../core/backup';
import { download, useApp } from './useApp';

export function BackupBanner() {
  const app = useApp();
  if (!backupDue(app.lastBackupAt, app.cases.length, app.today)) return null;
  return (
    <div class="banner note" data-testid="backup-banner">
      <p>{app.tr('backup.nag')}</p>
      <BackupButton />
    </div>
  );
}

export function BackupButton() {
  const app = useApp();
  return (
    <button
      class="btn"
      onClick={async () => {
        download(`hakka-backup-${app.today}.json`, await exportBackup(app.store, app.today), 'application/json');
        app.markBackedUp();
      }}
    >
      💾 {app.tr('backup.export')}
    </button>
  );
}

export function RestoreButton() {
  const app = useApp();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div>
      <label class="btn">
        📂 {app.tr('backup.import')}
        <input
          type="file"
          accept="application/json,.json"
          class="hidden"
          data-testid="restore-input"
          onChange={async (e) => {
            const f = e.currentTarget.files?.[0];
            if (!f) return;
            const r = await importBackup(app.store, await f.text());
            await app.refresh();
            setMsg(r.errors.length ? app.tr('backup.bad_file') : app.tr('backup.result', { added: r.added, updated: r.updated, skipped: r.skipped }));
          }}
        />
      </label>
      {msg && <p role="status" data-testid="restore-result">{msg}</p>}
    </div>
  );
}
