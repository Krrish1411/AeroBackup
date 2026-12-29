import { aeroBridge } from '../../bridge/aeroBridge';
import {
  applySystemRestore,
  cleanupRestoreStaging,
  installApkBundles,
} from '../../bridge/systemRestoreBridge';
import type {
  ArchiveManifest,
  RestoreConflictPolicy,
  RestoreMode,
} from '../../bridge/types';

export interface RunRestoreParams {
  activePath: string;
  paths: string[];
  manifest: ArchiveManifest | null;
  restoreMode: RestoreMode;
  conflictPolicy: RestoreConflictPolicy;
  silentApkInstall: boolean;
  isTier2: boolean;
}

export async function executeRestoreJob({
  activePath,
  paths,
  manifest,
  restoreMode,
  conflictPolicy,
  silentApkInstall,
  isTier2,
}: RunRestoreParams): Promise<string> {
  const targetRoot =
    restoreMode === 'system'
      ? `/storage/emulated/0/AeroBackup/.restore_staging/job-${Date.now()}`
      : '/storage/emulated/0/AeroBackup/Restored';
  const count = await aeroBridge.extractEntries(activePath, paths, targetRoot);
  const notes: string[] = [];

  try {
    if (restoreMode === 'system') {
      const mtimes: Record<string, number> = {};
      for (const e of manifest?.entries ?? []) mtimes[e.archivePath] = e.mtimeMs;
      const sys = await applySystemRestore({
        stagingDir: targetRoot,
        archivePaths: paths,
        mtimesJson: JSON.stringify(mtimes),
        conflictPolicy,
        restoreContacts: paths.includes('meta/contacts.json'),
        restoreCalls: paths.includes('meta/call_logs.json'),
        restoreCalendar: paths.includes('meta/calendar_events.json'),
        restoreMediaInPlace: true,
        cleanupStaging: false,
      });
      if (sys.mediaRestored > 0) notes.push(`${sys.mediaRestored} files restored (Gallery synced)`);
      if (sys.contactsInserted > 0) notes.push(`${sys.contactsInserted} contacts imported`);
      if (sys.callLogsInserted > 0) notes.push(`${sys.callLogsInserted} call logs restored`);
      if (sys.calendarInserted > 0) notes.push(`${sys.calendarInserted} calendar events added`);
      const skippedTotal = sys.mediaSkipped + sys.contactsSkipped;
      if (skippedTotal > 0) notes.push(`${skippedTotal} already up-to-date (skipped)`);
    }

    if (paths.some((p) => p.startsWith('android_ext/')) && isTier2) {
      const restored = await aeroBridge
        .restoreAppDataFolders(targetRoot)
        .catch(() => ({ restoredBuckets: 0 }));
      if (restored.restoredBuckets > 0) {
        notes.push(`${restored.restoredBuckets} app data buckets restored`);
      }
    }

    const apkPaths = paths
      .filter((p) => p.toLowerCase().endsWith('.apk'))
      .map((p) => `${targetRoot}/${p}`);
    if (apkPaths.length > 0 && silentApkInstall && isTier2) {
      const installRes = await aeroBridge.batchInstallApksSilent(apkPaths);
      notes.push(`Installed ${installRes.installed} app bundles via Shizuku`);
    } else if (apkPaths.length > 0) {
      const bundleRes = await installApkBundles(apkPaths);
      notes.push(`Opened installer for ${bundleRes.launched}/${bundleRes.totalBundles} app bundles`);
    }

    if (restoreMode === 'folder') {
      if (paths.some((p) => p.toLowerCase().endsWith('contacts.vcf'))) {
        notes.push('Tap contacts.vcf in your file manager to import contacts');
      }
      const baseMsg = `Restored ${count} ${count === 1 ? 'file' : 'files'} to Internal Storage/AeroBackup/Restored/`;
      return notes.length > 0 ? `${baseMsg} · ${notes.join(' · ')}` : baseMsg;
    }

    return notes.length > 0 ? notes.join(' · ') : `Processed ${count} entries.`;
  } finally {
    if (restoreMode === 'system') {
      await cleanupRestoreStaging(targetRoot).catch(() => undefined);
    }
  }
}
