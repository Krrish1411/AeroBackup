import { aeroBridge } from '../../bridge/aeroBridge';
import {
  applySystemRestore,
  cleanupRestoreStaging,
  installApkBundles,
} from '../../bridge/systemRestoreBridge';
import type {
  ArchiveManifest,
  ProgressCallback,
  RestoreConflictPolicy,
  RestoreMode,
} from '../../bridge/types';
import type { RestoreReceipt } from './RestoreVerificationReceipt';

export interface RunRestoreParams {
  activePath: string;
  paths: string[];
  manifest: ArchiveManifest | null;
  restoreMode: RestoreMode;
  conflictPolicy: RestoreConflictPolicy;
  silentApkInstall: boolean;
  isTier2: boolean;
  restoreSms: boolean;
  passphrase?: string;
  onProgress?: ProgressCallback;
}

export async function executeRestoreJob({
  activePath,
  paths,
  manifest,
  restoreMode,
  conflictPolicy,
  silentApkInstall,
  isTier2,
  restoreSms,
  passphrase,
  onProgress,
}: RunRestoreParams): Promise<RestoreReceipt> {
  const archiveName = activePath.split('/').pop() ?? activePath;
  const targetRoot =
    restoreMode === 'system'
      ? `/storage/emulated/0/AeroBackup/.restore_staging/job-${Date.now()}`
      : '/storage/emulated/0/AeroBackup/Restored';
  const count = await aeroBridge.extractEntries(
    activePath,
    paths,
    targetRoot,
    onProgress,
    passphrase
  );
  const notes: string[] = [];

  let contactsInserted = 0;
  let contactsSkipped = 0;
  let callLogsInserted = 0;
  let calendarInserted = 0;
  let smsRestored = 0;
  let smsSkipped = 0;
  let mediaRestored = 0;
  let mediaSkipped = 0;
  let appsInstalled = 0;
  let appDataBuckets = 0;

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
        restoreSms: restoreSms && paths.includes('meta/sms_threads.json'),
        restoreMediaInPlace: true,
        cleanupStaging: false,
      });
      contactsInserted = sys.contactsInserted;
      contactsSkipped = sys.contactsSkipped;
      callLogsInserted = sys.callLogsInserted;
      calendarInserted = sys.calendarInserted;
      smsRestored = sys.smsRestored ?? 0;
      smsSkipped = sys.smsSkipped ?? 0;
      mediaRestored = sys.mediaRestored;
      mediaSkipped = sys.mediaSkipped;
      if (sys.mediaRestored > 0) notes.push(`${sys.mediaRestored} files restored (Gallery synced)`);
      if (sys.contactsInserted > 0) notes.push(`${sys.contactsInserted} contacts imported`);
      if (sys.callLogsInserted > 0) notes.push(`${sys.callLogsInserted} call logs restored`);
      if (sys.calendarInserted > 0) notes.push(`${sys.calendarInserted} calendar events added`);
      if (smsRestored > 0) notes.push(`${smsRestored} SMS messages restored`);
      const skippedTotal = sys.mediaSkipped + sys.contactsSkipped + smsSkipped;
      if (skippedTotal > 0) notes.push(`${skippedTotal} already up-to-date (skipped)`);
    }

    if (paths.some((p) => p.startsWith('android_ext/')) && isTier2) {
      const restored = await aeroBridge
        .restoreAppDataFolders(targetRoot)
        .catch(() => ({ restoredBuckets: 0 }));
      appDataBuckets = restored.restoredBuckets;
      if (restored.restoredBuckets > 0) {
        notes.push(`${restored.restoredBuckets} app data buckets restored`);
      }
    }

    const apkPaths = paths
      .filter((p) => p.toLowerCase().endsWith('.apk'))
      .map((p) => `${targetRoot}/${p}`);
    if (apkPaths.length > 0 && silentApkInstall && isTier2) {
      const installRes = await aeroBridge.batchInstallApksSilent(apkPaths);
      appsInstalled = installRes.installed;
      notes.push(`Installed ${installRes.installed} app bundles via Shizuku`);
    } else if (apkPaths.length > 0) {
      const bundleRes = await installApkBundles(apkPaths);
      appsInstalled = bundleRes.launched;
      notes.push(`Opened installer for ${bundleRes.launched}/${bundleRes.totalBundles} app bundles`);
    }

    const summaryText =
      restoreMode === 'folder'
        ? notes.length > 0
          ? `Restored ${count} files to Internal Storage/AeroBackup/Restored/ · ${notes.join(' · ')}`
          : `Restored ${count} ${count === 1 ? 'file' : 'files'} to Internal Storage/AeroBackup/Restored/`
        : notes.length > 0
          ? notes.join(' · ')
          : `Processed ${count} entries.`;

    return {
      summaryText,
      mode: restoreMode,
      completedAtMs: Date.now(),
      archiveName,
      contactsInserted,
      contactsSkipped,
      callLogsInserted,
      calendarInserted,
      smsRestored,
      smsSkipped,
      mediaRestored,
      mediaSkipped,
      appsInstalled,
      appDataBuckets,
    };
  } finally {
    if (restoreMode === 'system') {
      await cleanupRestoreStaging(targetRoot).catch(() => undefined);
    }
  }
}
