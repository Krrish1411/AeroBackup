import { Capacitor } from '@capacitor/core';
import { isNativeAndroid } from './nativeHelpers';
import { DeviceUtilities, SystemRestore } from './nativePlugins';
import type { RestoreConflictPolicy, SystemRestoreSummary } from './types';

export type SystemAppTarget = 'contacts' | 'dialer' | 'gallery' | 'calendar';

export interface PickedFolderResult {
  cancelled: boolean;
  path?: string;
  displayName?: string;
}

export interface PreviewFileResult {
  filePath: string;
  sizeBytes: number;
  ext: string;
  textContent?: string;
}

export interface ApplySystemRestoreOptions {
  stagingDir: string;
  archivePaths: string[];
  mtimesJson: string;
  conflictPolicy: RestoreConflictPolicy;
  restoreContacts: boolean;
  restoreCalls: boolean;
  restoreCalendar: boolean;
  restoreSms?: boolean;
  restoreMediaInPlace: boolean;
  cleanupStaging?: boolean;
}

export function toWebViewFileUrl(filePath: string): string {
  if (!filePath) return '';
  if (filePath.startsWith('http://') || filePath.startsWith('https://') || filePath.startsWith('data:')) {
    return filePath;
  }
  return isNativeAndroid() ? Capacitor.convertFileSrc(filePath) : filePath;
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
        p.startsWith('custom/') ||
        p.startsWith('whatsapp/')
    ).length;
    return {
      contactsInserted: options.restoreContacts ? 12 : 0,
      contactsSkipped: 0,
      callLogsInserted: options.restoreCalls ? 24 : 0,
      calendarInserted: options.restoreCalendar ? 3 : 0,
      smsSupported: true,
      smsRestored: options.restoreSms ? 18 : 0,
      smsSkipped: 0,
      mediaRestored: options.restoreMediaInPlace ? mediaCount : 0,
      mediaSkipped: 0,
      mediaScanned: options.restoreMediaInPlace ? mediaCount : 0,
    };
  }
  return SystemRestore.applySystemRestore(options);
}

export async function installApkBundles(
  apkPaths: string[]
): Promise<{ launched: number; totalBundles: number }> {
  if (!isNativeAndroid()) {
    return { launched: apkPaths.length > 0 ? 1 : 0, totalBundles: apkPaths.length > 0 ? 1 : 0 };
  }
  return SystemRestore.installApkBundles({ apkPaths });
}

export async function cleanupRestoreStaging(
  stagingDir: string
): Promise<{ cleaned: boolean }> {
  if (!isNativeAndroid()) return { cleaned: true };
  return SystemRestore.cleanupRestoreStaging({ stagingDir });
}

export async function restartApp(): Promise<void> {
  if (!isNativeAndroid()) {
    window.location.reload();
    return;
  }
  await DeviceUtilities.restartApp();
}

export async function openSystemApp(target: SystemAppTarget): Promise<boolean> {
  if (!isNativeAndroid()) return true;
  const res = await DeviceUtilities.openSystemApp({ target });
  return Boolean(res.launched);
}

export async function extractPreviewFile(
  archivePath: string,
  entryPath: string
): Promise<PreviewFileResult> {
  if (!isNativeAndroid()) {
    return {
      filePath: entryPath,
      sizeBytes: 2048,
      ext: entryPath.split('.').pop()?.toLowerCase() ?? '',
      textContent: entryPath.endsWith('.json')
        ? JSON.stringify(
            [{ name: 'Preview Contact', phone: '+91 98765 43210' }],
            null,
            2
          )
        : `Preview placeholder for ${entryPath} (run on Android to inspect real file contents).`,
    };
  }
  return DeviceUtilities.extractPreviewFile({ archivePath, entryPath });
}

export async function cleanupPreviewCache(): Promise<void> {
  if (!isNativeAndroid()) return;
  await DeviceUtilities.cleanupPreviewCache().catch(() => undefined);
}
