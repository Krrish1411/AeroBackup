import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { APP_VERSION } from '../lib/version';
import { mockBridge } from './mockBridge';
import type {
  AccessTierStatus,
  ArchiveManifest,
  ArchiveSummary,
  BackupJobRequest,
  DuplicateGroup,
  JobProgressEvent,
  ProgressCallback,
  StorageScanResult,
  UsbLinkStatus,
  VerifyPurgeResult,
} from './types';

interface AeroCoreNativePlugin {
  listLocalArchives: () => Promise<{ archives?: ArchiveSummary[] }>;
  createArchive: (opts: {
    jobId: string;
    entriesJson: string;
    outputFileName: string;
    optionsJson: string;
  }) => Promise<{ data?: ArchiveManifest }>;
  inspectArchive: (opts: { archivePath: string }) => Promise<{ data?: ArchiveManifest }>;
  verifyArchive: (opts: { jobId: string; archivePath: string }) => Promise<{ data?: { ok?: boolean } }>;
  extractEntries: (opts: {
    jobId: string;
    archivePath: string;
    selectedJson: string;
    destDir: string;
  }) => Promise<{ data?: number }>;
  scanStorage: (opts: { jobId: string; rootsJson: string }) => Promise<{ data?: StorageScanResult }>;
  findDuplicates: (opts: {
    jobId: string;
    rootsJson: string;
    minBytes: number;
  }) => Promise<{ data?: DuplicateGroup[] }>;
  deleteVerifiedFiles: (opts: { paths: string[] }) => Promise<{
    purgedCount: number;
    reclaimedBytes: number;
    failedPaths: string[];
  }>;
  cancelJob: (opts: { jobId: string }) => Promise<void>;
  addListener: (
    eventName: 'jobProgress',
    listenerFunc: (event: JobProgressEvent) => void
  ) => Promise<PluginListenerHandle>;
}

interface AndroidDataNativePlugin {
  getTierStatus: () => Promise<Partial<AccessTierStatus>>;
  openAllFilesAccessSettings: () => Promise<Partial<AccessTierStatus>>;
  requestRuntimePermissions: () => Promise<Partial<AccessTierStatus>>;
  stageTier1Categories: (opts: {
    jobId: string;
    categories: string[];
  }) => Promise<{ entriesJson: string }>;
  cleanupStaging: (opts: { jobId: string }) => Promise<void>;
}

interface ShizukuBridgeNativePlugin {
  getStatus: () => Promise<{ installed: boolean; running: boolean; granted: boolean }>;
  requestPermission: () => Promise<{ granted: boolean }>;
}

const AeroCore = registerPlugin<AeroCoreNativePlugin>('AeroCore');
const AndroidData = registerPlugin<AndroidDataNativePlugin>('AndroidData');
const ShizukuBridge = registerPlugin<ShizukuBridgeNativePlugin>('ShizukuBridge');

let lastStatusBarTheme: 'light' | 'dark' | null = null;

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform();
}

export async function setNativeStatusBarStyle(
  resolvedTheme: 'light' | 'dark'
): Promise<void> {
  if (!isNativeAndroid() || lastStatusBarTheme === resolvedTheme) {
    return;
  }
  lastStatusBarTheme = resolvedTheme;
  try {
    await StatusBar.setStyle({
      style: resolvedTheme === 'dark' ? Style.Dark : Style.Light,
    });
  } catch {
    // Ignore safely if StatusBar plugin is unavailable on specific WebViews.
  }
}

async function mergeTierStatus(
  base?: Partial<AccessTierStatus>
): Promise<AccessTierStatus> {
  const tier = base ?? (await AndroidData.getTierStatus());
  const shizuku = await ShizukuBridge.getStatus().catch(() => ({
    installed: false,
    running: false,
    granted: false,
  }));
  return {
    tier1Granted: Boolean(tier.tier1Granted),
    allFilesGranted: Boolean(tier.allFilesGranted),
    smsGranted: Boolean(tier.smsGranted),
    callsGranted: Boolean(tier.callsGranted),
    contactsGranted: Boolean(tier.contactsGranted),
    shizukuInstalled: shizuku.installed,
    shizukuGranted: shizuku.granted,
    activeTier: shizuku.granted ? 2 : 1,
  };
}

async function withProgressListener<T>(
  jobId: string,
  onProgress: ProgressCallback | undefined,
  run: () => Promise<T>
): Promise<T> {
  let handle: PluginListenerHandle | null = null;
  if (onProgress) {
    handle = await AeroCore.addListener('jobProgress', (event) => {
      if (event.jobId === jobId) {
        onProgress(event);
      }
    });
  }
  try {
    return await run();
  } finally {
    await handle?.remove();
  }
}

export const aeroBridge = {
  isNativeAndroid,
  setNativeStatusBarStyle,

  async getTierStatus(): Promise<AccessTierStatus> {
    if (!isNativeAndroid()) return mockBridge.getTierStatus();
    return mergeTierStatus();
  },

  async requestPermissions(): Promise<AccessTierStatus> {
    if (!isNativeAndroid()) return mockBridge.requestPermissions();
    const updated = await AndroidData.requestRuntimePermissions();
    return mergeTierStatus(updated);
  },

  async requestAllFilesAccess(): Promise<AccessTierStatus> {
    if (!isNativeAndroid()) return mockBridge.requestAllFilesAccess();
    const updated = await AndroidData.openAllFilesAccessSettings();
    return mergeTierStatus(updated);
  },

  async requestShizukuPermission(): Promise<AccessTierStatus> {
    if (!isNativeAndroid()) return mockBridge.requestShizukuPermission();
    await ShizukuBridge.requestPermission();
    return mergeTierStatus();
  },

  async listLocalArchives(): Promise<ArchiveSummary[]> {
    if (!isNativeAndroid()) return mockBridge.listLocalArchives();
    const res = await AeroCore.listLocalArchives();
    return res.archives ?? [];
  },

  async startBackup(
    request: BackupJobRequest,
    onProgress?: ProgressCallback
  ): Promise<ArchiveSummary> {
    if (!isNativeAndroid()) return mockBridge.startBackup(request, onProgress);
    const jobId = `backup-${Date.now()}`;
    const staged = await AndroidData.stageTier1Categories({
      jobId,
      categories: request.categories,
    });
    const optionsJson = JSON.stringify({
      compression_level: request.compressionLevel,
      enable_lossless_jxl: request.enableLosslessJxl,
      device_model: 'Android Device',
      android_sdk: 35,
      tier_used: 1,
      app_version: APP_VERSION,
    });
    try {
      const res = await withProgressListener(jobId, onProgress, () =>
        AeroCore.createArchive({
          jobId,
          entriesJson: staged.entriesJson,
          outputFileName: request.outputFileName,
          optionsJson,
        })
      );
      const manifest = res.data;
      return {
        archiveId: manifest?.archiveId ?? jobId,
        fileName: request.outputFileName,
        filePath: `/storage/emulated/0/AeroBackup/${request.outputFileName}`,
        createdUnixMs: manifest?.createdUnixMs ?? Date.now(),
        appVersion: manifest?.appVersion ?? APP_VERSION,
        deviceModel: manifest?.deviceModel ?? 'Android Device',
        androidSdk: manifest?.androidSdk ?? 35,
        tierUsed: manifest?.tierUsed ?? 1,
        totalOriginalBytes: manifest?.totalOriginalBytes ?? 0,
        totalStoredBytes: manifest?.totalStoredBytes ?? 0,
        dedupSavedBytes: manifest?.dedupSavedBytes ?? 0,
        jxlSavedBytes: manifest?.jxlSavedBytes ?? 0,
        entryCount: manifest?.entryCount ?? 0,
        verified: true,
      };
    } finally {
      await AndroidData.cleanupStaging({ jobId }).catch(() => undefined);
    }
  },

  async cancelJob(jobId: string): Promise<void> {
    if (!isNativeAndroid()) return mockBridge.cancelJob(jobId);
    await AeroCore.cancelJob({ jobId });
  },

  async inspectArchive(archivePath: string): Promise<ArchiveManifest> {
    if (!isNativeAndroid()) return mockBridge.inspectArchive(archivePath);
    const res = await AeroCore.inspectArchive({ archivePath });
    if (!res.data) throw new Error('Empty manifest response');
    return res.data;
  },

  async verifyArchive(
    archivePath: string,
    onProgress?: ProgressCallback
  ): Promise<boolean> {
    if (!isNativeAndroid()) return mockBridge.verifyArchive(archivePath, onProgress);
    const jobId = `verify-${Date.now()}`;
    const res = await withProgressListener(jobId, onProgress, () =>
      AeroCore.verifyArchive({ jobId, archivePath })
    );
    return Boolean(res.data?.ok);
  },

  async extractEntries(
    archivePath: string,
    entryPaths: string[],
    targetDir: string,
    onProgress?: ProgressCallback
  ): Promise<number> {
    if (!isNativeAndroid()) {
      return mockBridge.extractEntries(archivePath, entryPaths, targetDir, onProgress);
    }
    const jobId = `extract-${Date.now()}`;
    const res = await withProgressListener(jobId, onProgress, () =>
      AeroCore.extractEntries({
        jobId,
        archivePath,
        selectedJson: JSON.stringify(entryPaths),
        destDir: targetDir,
      })
    );
    return res.data ?? 0;
  },

  async scanStorage(): Promise<StorageScanResult> {
    if (!isNativeAndroid()) return mockBridge.scanStorage();
    const res = await AeroCore.scanStorage({
      jobId: `scan-${Date.now()}`,
      rootsJson: JSON.stringify(['/storage/emulated/0']),
    });
    if (!res.data) throw new Error('Empty scan response');
    return res.data;
  },

  async findDuplicates(): Promise<DuplicateGroup[]> {
    if (!isNativeAndroid()) return mockBridge.findDuplicates();
    const res = await AeroCore.findDuplicates({
      jobId: `dups-${Date.now()}`,
      rootsJson: JSON.stringify(['/storage/emulated/0']),
      minBytes: 4096,
    });
    return res.data ?? [];
  },

  async verifyAndPurge(
    paths: string[],
    archivePath: string,
    onProgress?: ProgressCallback
  ): Promise<VerifyPurgeResult> {
    if (!isNativeAndroid()) return mockBridge.verifyAndPurge(paths, archivePath, onProgress);
    const verified = await this.verifyArchive(archivePath, onProgress);
    if (!verified) {
      return {
        archivePath,
        archiveVerified: false,
        purgedCount: 0,
        reclaimedBytes: 0,
        failedPaths: paths,
      };
    }
    const deleted = await AeroCore.deleteVerifiedFiles({ paths });
    return {
      archivePath,
      archiveVerified: true,
      purgedCount: deleted.purgedCount,
      reclaimedBytes: deleted.reclaimedBytes,
      failedPaths: deleted.failedPaths,
    };
  },

  startUsbLink(): Promise<UsbLinkStatus> {
    return mockBridge.startUsbLink();
  },

  stopUsbLink(): Promise<UsbLinkStatus> {
    return mockBridge.stopUsbLink();
  },
};
