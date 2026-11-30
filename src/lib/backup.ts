import { useEffect, useState } from 'react';
import type { AppData } from './types';
import { downloadJSON } from './importExport';
import { storageKey } from './env';

/**
 * Backup-due reminder, per device. Remembers when this browser last exported a JSON backup
 * and nudges after 30 days. Only reads and writes this one key; if storage is blocked it stays quiet.
 */
const KEY = storageKey('coster-budget:backup');
const DAY = 86_400_000;
export const BACKUP_EVERY_DAYS = 30;

interface BackupMeta {
  lastExportAt?: number;
  /** When the clock first started on this device, so existing budgets get 30 days of grace. */
  clockStart?: number;
  snoozeUntil?: number;
}

const read = (): BackupMeta | null => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as BackupMeta; } catch { return null; }
};
const write = (patch: Partial<BackupMeta>, notify = true) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
    if (notify) window.dispatchEvent(new Event(KEY));
  } catch { /* blocked: just don't remember */ }
};

export const markExported = (now = Date.now()) => write({ lastExportAt: now, snoozeUntil: undefined });
export const snooze = (days = 7, now = Date.now()) => write({ snoozeUntil: now + days * DAY });
export const lastExport = (): number | undefined => read()?.lastExportAt;

/** Download the backup and reset the clock. */
export function exportBackup(data: AppData) {
  downloadJSON(data);
  markExported();
}

const worthSaving = (data: AppData) =>
  data.txns.length > 0 || Object.values(data.months).some((m) => m.groups.some((g) => g.lines.some((l) => l.plan > 0)));

export function backupDue(data: AppData, now = Date.now()): { due: boolean; days?: number } {
  const meta = read();
  if (!meta || !worthSaving(data)) return { due: false };
  if (!meta.lastExportAt && !meta.clockStart) { write({ clockStart: now }, false); return { due: false }; }
  const since = meta.lastExportAt ?? meta.clockStart!;
  const days = Math.floor((now - since) / DAY);
  if (meta.snoozeUntil && meta.snoozeUntil > now) return { due: false, days };
  return { due: days >= BACKUP_EVERY_DAYS, days };
}

/** Re-renders when this tab exports or snoozes, or another tab does. */
export function useBackupTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) bump(); };
    window.addEventListener(KEY, bump);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(KEY, bump); window.removeEventListener('storage', onStorage); };
  }, []);
}
