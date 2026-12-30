import { registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import type { AccessTierStatus, JobProgressEvent, UsbLinkStatus } from './types';

export interface RawRes {
  data?: unknown;
}

export interface AeroCoreNativePlugin {
  getEngineInfo: () => Promise<RawRes>;
  listLocalArchives: () => Promise<{ archives?: unknown[] }>;
  createArchive: (o: {
    jobId: string;
    entriesJson: string;
    outputFileName: string;
    optionsJson: string;
    passphrase?: string;
    baseArchivePath?: string;
    basePassphrase?: string;
  }) => Promise<RawRes>;
  inspectArchive: (o: { archivePath: string; passphrase?: string }) => Promise<RawRes>;
  verifyArchive: (o: {
    jobId: string;
    archivePath: string;
    passphrase?: string;
  }) => Promise<RawRes>;
  extractEntries: (o: {
    jobId: string;
    archivePath: string;
    selectedJson: string;
    destDir: string;
    passphrase?: string;
  }) => Promise<{ data?: number }>;
  scanStorage: (o: { jobId: string; rootsJson: string }) => Promise<RawRes>;
  findDuplicates: (o: {
    jobId: string;
    rootsJson: string;
    minBytes: number;
  }) => Promise<RawRes>;
  deleteVerifiedFiles: (o: { paths: string[] }) => Promise<{
    purgedCount: number;
    reclaimedBytes: number;
    failedPaths: string[];
  }>;
  deleteArchive: (o: { archivePath: string }) => Promise<{ deleted: boolean }>;
  cancelJob: (o: { jobId: string }) => Promise<void>;
  addListener: (
    eventName: 'jobProgress',
    listenerFunc: (event: JobProgressEvent) => void
  ) => Promise<PluginListenerHandle>;
}

export interface AndroidDataNativePlugin {
  getTierStatus: () => Promise<Partial<AccessTierStatus>>;
  openAllFilesAccessSettings: () => Promise<Partial<AccessTierStatus>>;
  requestRuntimePermissions: () => Promise<Partial<AccessTierStatus>>;
  stageTier1Categories: (o: {
    jobId: string;
    categories: string[];
    customFolders?: string[];
  }) => Promise<{ entriesJson: string }>;
  cleanupStaging: (o: { jobId: string }) => Promise<void>;
  pickExternalArchive: () => Promise<{
    cancelled: boolean;
    fileName?: string;
    filePath?: string;
  }>;
  promptInstallApk: (o: { apkPath: string }) => Promise<{ launched: boolean }>;
  getDeviceStorageBreakdown: () => Promise<Record<string, unknown>>;
  openUsageAccessSettings: () => Promise<{ usageStatsGranted: boolean }>;
  openAppInfoSettings: (o: { packageName: string }) => Promise<{ launched: boolean }>;
}

export interface ShizukuBridgeNativePlugin {
  getStatus: () => Promise<{
    installed: boolean;
    running: boolean;
    granted: boolean;
  }>;
  requestPermission: () => Promise<{ granted: boolean }>;
  stageAppDataFolders: (o: {
    jobId: string;
    packages: string[];
  }) => Promise<{ entriesJson: string }>;
  restoreAppDataFolders: (o: {
    extractedDir: string;
  }) => Promise<{ restoredBuckets: number }>;
  stageSmsHistory: (o: {
    jobId: string;
  }) => Promise<{ jobId: string; entriesJson: string; count: number }>;
  batchInstallApksSilent: (o: {
    apkPaths: string[];
  }) => Promise<{ installed: number; failed: string[] }>;
}

export interface UsbLinkNativePlugin {
  startUsbLink: (opts?: { mode?: 'wifi' | 'usb' }) => Promise<UsbLinkStatus>;
  stopUsbLink: () => Promise<UsbLinkStatus>;
  getUsbLinkStatus: () => Promise<UsbLinkStatus>;
}

export interface SystemRestoreNativePlugin {
  pickCustomFolder: () => Promise<{
    cancelled: boolean;
    path?: string;
    displayName?: string;
  }>;
  applySystemRestore: (o: {
    stagingDir: string;
    archivePaths: string[];
    mtimesJson: string;
    conflictPolicy: 'skip' | 'rename' | 'overwrite';
    restoreContacts: boolean;
    restoreCalls: boolean;
    restoreCalendar: boolean;
    restoreSms?: boolean;
    restoreMediaInPlace: boolean;
    cleanupStaging?: boolean;
  }) => Promise<{
    contactsInserted: number;
    contactsSkipped: number;
    callLogsInserted: number;
    calendarInserted: number;
    smsSupported?: boolean;
    smsRestored?: number;
    smsSkipped?: number;
    smsReason?: string;
    mediaRestored: number;
    mediaSkipped: number;
    mediaScanned: number;
  }>;
  installApkBundles: (o: {
    apkPaths: string[];
  }) => Promise<{ launched: number; totalBundles: number }>;
  cleanupRestoreStaging: (o: { stagingDir: string }) => Promise<{ cleaned: boolean }>;
}

export interface DeviceUtilitiesNativePlugin {
  restartApp: () => Promise<{ restarting: boolean }>;
  openSystemApp: (o: {
    target: 'contacts' | 'dialer' | 'gallery' | 'calendar';
  }) => Promise<{ launched: boolean }>;
  extractPreviewFile: (o: {
    archivePath: string;
    entryPath: string;
  }) => Promise<{
    filePath: string;
    sizeBytes: number;
    ext: string;
    textContent?: string;
  }>;
  cleanupPreviewCache: () => Promise<{ cleaned: boolean }>;
}

export interface BiometricVaultNativePlugin {
  isAvailable: () => Promise<{ available: boolean; enrolled: boolean; reason: string }>;
  hasSavedPassphrase: () => Promise<{ hasSaved: boolean }>;
  savePassphrase: (o: { passphrase: string }) => Promise<{ saved: boolean }>;
  unlockPassphrase: () => Promise<{ passphrase: string }>;
  clearPassphrase: () => Promise<{ cleared: boolean }>;
}

export const AeroCore = registerPlugin<AeroCoreNativePlugin>('AeroCore');
export const AndroidData = registerPlugin<AndroidDataNativePlugin>('AndroidData');
export const ShizukuBridge =
  registerPlugin<ShizukuBridgeNativePlugin>('ShizukuBridge');
export const UsbLink = registerPlugin<UsbLinkNativePlugin>('UsbLink');
export const SystemRestore =
  registerPlugin<SystemRestoreNativePlugin>('SystemRestore');
export const DeviceUtilities =
  registerPlugin<DeviceUtilitiesNativePlugin>('DeviceUtilities');
export const BiometricVault =
  registerPlugin<BiometricVaultNativePlugin>('BiometricVault');
