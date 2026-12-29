import { isNativeAndroid } from './nativeHelpers';
import { SystemRestore } from './nativePlugins';
import type { RestoreConflictPolicy, SystemRestoreSummary } from './types';

export interface PickedFolderResult {
  cancelled: boolean;
  path?: string;
  displayName?: string;
}

export interface ApplySystemRestoreOptions {
  stagingDir: string;
  archivePaths: string[];
  mtimesJson: string;
  conflictPolicy: RestoreConflictPolicy;
  restoreContacts: boolean;
  restoreCalls: boolean;
  restoreCalendar: boolean;
  restoreMediaInPlace: boolean;
  cleanupStaging?: boolean;
}

export async function pickCustomFolder(): Promise<PickedFolderResult> {
  if (!isNativeAndroid()) {
    return {
      cancelled: false,
      path: '/storage/emulated/0/WorkDocs',
      displayName: 'WorkDocs',
    };
  }
  return SystemRestore.pickCustomFolder();
}

export async function applySystemRestore(
  options: ApplySystemRestoreOptions
): Promise<SystemRestoreSummary> {
  if (!isNativeAndroid()) {
    const mediaCount = options.archivePaths.filter(
      (p) =>
        p.startsWith('photos/') ||
        p.startsWith('videos/') ||
        p.startsWith('docs/') ||
        p.startsWith('downloads/') ||
        p.startsWith('recordings/') ||
        p.startsWith('custom/')
    ).length;
    return {
      contactsInserted: options.restoreContacts ? 12 : 0,
      contactsSkipped: 0,
      callLogsInserted: options.restoreCalls ? 24 : 0,
      calendarInserted: options.restoreCalendar ? 3 : 0,
      mediaRestored: options.restoreMediaInPlace ? mediaCount : 0,
      mediaSkipped: 0,
      mediaScanned: options.restoreMediaInPlace ? mediaCount : 0,
    };
  }
  return SystemRestore.applySystemRestore(options);
}
