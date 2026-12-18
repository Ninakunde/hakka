// Buttons to save cases to a file and to restore them, plus the reminder.
import { useState } from 'preact/hooks';
import { backupDue, exportBackup, importBackup } from '../../core/backup';
import { download, useApp } from './useApp';

// Reminder shown when a backup is due.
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

// Counts as backed up only if the download could be created.
export function BackupButton() {
  const app = useApp();
  const [failed, setFailed] = useState(false);
  return (
    <div>
      <button
        class="btn"
        onClick={async () => {
          const ok = download(`hakka-backup-${app.today}.json`, await exportBackup(app.store, app.today), 'application/json');
          setFailed(!ok);
          if (ok) app.markBackedUp();
        }}
      >
        💾 {app.tr('backup.export')}
      </button>
      <p class="small">{app.tr('backup.no_photos')}</p>
      {failed && <p class="banner danger" role="alert">{app.tr('backup.failed')}</p>}
    </div>
  );
}

// Read a chosen backup file and say how many cases were added, updated or skipped.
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
          class="sr-only"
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
