import { Capacitor } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { APP_VERSION } from '../lib/version';
import { mockBridge } from './mockBridge';
import {
  mapNativeDuplicateGroups,
  mapNativeManifest,
  mapNativeScanResult,
} from './nativeMappers';
import { AeroCore, AndroidData, ShizukuBridge } from './nativePlugins';
import type {
  AccessTierStatus,
  ArchiveManifest,
  ArchiveSummary,
  BackupJobRequest,
  DuplicateGroup,
  ProgressCallback,
  StorageScanResult,
  UsbLinkStatus,
  VerifyPurgeResult,
} from './types';

let lastStatusBarTheme: 'light' | 'dark' | null = null;

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform();
}

export async function setNativeStatusBarStyle(
  resolvedTheme: 'light' | 'dark'
): Promise<void> {
  if (!isNativeAndroid() || lastStatusBarTheme === resolvedTheme) return;
  lastStatusBarTheme = resolvedTheme;
  try {
    await StatusBar.setStyle({
      style: resolvedTheme === 'dark' ? Style.Dark : Style.Light,
    });
  } catch {
    // Ignore safely if StatusBar plugin is unavailable on specific WebViews.
  }
}

async function mergeTierStatus(base?: Partial<AccessTierStatus>): Promise<AccessTierStatus> {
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
    deviceModel: tier.deviceModel,
    androidSdk: tier.androidSdk,
    totalCapacityBytes: tier.totalCapacityBytes,
    usedBytes: tier.usedBytes,
  };
}

async function withProgressListener<T>(
  jobId: string,
  onProgress: ProgressCallback | undefined,
  run: () => Promise<T>
): Promise<T> {
  const handle: PluginListenerHandle | null = onProgress
    ? await AeroCore.addListener('jobProgress', (ev) => {
        if (ev.jobId === jobId) onProgress(ev);
      })
    : null;
  try {
    return await run();
  } finally {
    await handle?.remove();
  }
}

function parseJsonArray(raw: string): unknown[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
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
    return mergeTierStatus(await AndroidData.requestRuntimePermissions());
  },

  async requestAllFilesAccess(): Promise<AccessTierStatus> {
    if (!isNativeAndroid()) return mockBridge.requestAllFilesAccess();
    return mergeTierStatus(await AndroidData.openAllFilesAccessSettings());
  },

  async requestShizukuPermission(): Promise<AccessTierStatus> {
    if (!isNativeAndroid()) return mockBridge.requestShizukuPermission();
    await ShizukuBridge.requestPermission();
    return mergeTierStatus();
  },

  async listLocalArchives(): Promise<ArchiveSummary[]> {
    if (!isNativeAndroid()) return mockBridge.listLocalArchives();
    const res = await AeroCore.listLocalArchives();
    const rawList = Array.isArray(res.archives) ? res.archives : [];
    return rawList.map((entry) => {
      const o = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const filePath = typeof o.filePath === 'string' ? o.filePath : '';
      return {
        archiveId: typeof o.archiveId === 'string' && o.archiveId ? o.archiveId : filePath,
        fileName: typeof o.fileName === 'string' ? o.fileName : filePath.split('/').pop() ?? '',
        filePath,
        createdUnixMs: Number(o.createdUnixMs) || 0,
        appVersion: typeof o.appVersion === 'string' ? o.appVersion : APP_VERSION,
        deviceModel: typeof o.deviceModel === 'string' ? o.deviceModel : 'Android Device',
        androidSdk: Number(o.androidSdk) || 35,
        tierUsed: o.tierUsed === 2 ? 2 : 1,
        totalOriginalBytes: Number(o.totalOriginalBytes) || 0,
        totalStoredBytes: Number(o.totalStoredBytes) || 0,
        dedupSavedBytes: Number(o.dedupSavedBytes) || 0,
        jxlSavedBytes: Number(o.jxlSavedBytes) || 0,
        entryCount: Number(o.entryCount) || 0,
        verified: Boolean(o.verified),
      };
    });
  },

  async startBackup(
    request: BackupJobRequest,
    onProgress?: ProgressCallback
  ): Promise<ArchiveSummary> {
    if (!isNativeAndroid()) return mockBridge.startBackup(request, onProgress);
    const jobId = `backup-${Date.now()}`;
    const tier = await mergeTierStatus();
    const staged = await AndroidData.stageTier1Categories({
      jobId,
      categories: request.categories,
    });
    const combined = parseJsonArray(staged.entriesJson);

    if (request.categories.includes('app_data') && tier.shizukuGranted) {
      const shizukuStaged = await ShizukuBridge.stageAppDataFolders({
        jobId,
        packages: [],
      }).catch(() => ({ entriesJson: '[]' }));
      combined.push(...parseJsonArray(shizukuStaged.entriesJson));
    }

    const optionsJson = JSON.stringify({
      compression_level: request.compressionLevel,
      enable_lossless_jxl: request.enableLosslessJxl,
      device_model: tier.deviceModel ?? 'Android Device',
      android_sdk: tier.androidSdk ?? 35,
      tier_used: tier.activeTier,
      app_version: APP_VERSION,
    });
    try {
      const res = await withProgressListener(jobId, onProgress, () =>
        AeroCore.createArchive({
          jobId,
          entriesJson: JSON.stringify(combined),
          outputFileName: request.outputFileName,
          optionsJson,
        })
      );
      const manifest = mapNativeManifest((res.data ?? {}) as Record<string, unknown>);
      return {
        archiveId: manifest.archiveId || jobId,
        fileName: request.outputFileName,
        filePath: `/storage/emulated/0/AeroBackup/${request.outputFileName}`,
        createdUnixMs: manifest.createdUnixMs || Date.now(),
        appVersion: manifest.appVersion,
        deviceModel: manifest.deviceModel,
        androidSdk: manifest.androidSdk,
        tierUsed: manifest.tierUsed,
        totalOriginalBytes: manifest.totalOriginalBytes,
        totalStoredBytes: manifest.totalStoredBytes,
        dedupSavedBytes: manifest.dedupSavedBytes,
        jxlSavedBytes: manifest.jxlSavedBytes,
        entryCount: manifest.entryCount,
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
    if (!res.data || typeof res.data !== 'object') {
      throw new Error('Empty manifest response');
    }
    return mapNativeManifest(res.data as Record<string, unknown>);
  },

  async verifyArchive(archivePath: string, onProgress?: ProgressCallback): Promise<boolean> {
    if (!isNativeAndroid()) return mockBridge.verifyArchive(archivePath, onProgress);
    const jobId = `verify-${Date.now()}`;
    const res = await withProgressListener(jobId, onProgress, () =>
      AeroCore.verifyArchive({ jobId, archivePath })
    );
    return Boolean(((res.data ?? {}) as Record<string, unknown>).ok);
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
    const tier = await AndroidData.getTierStatus().catch(() => ({}));
    const res = await AeroCore.scanStorage({
      jobId: `scan-${Date.now()}`,
      rootsJson: JSON.stringify(['/storage/emulated/0']),
    });
    if (!res.data || typeof res.data !== 'object') {
      throw new Error('Empty scan response');
    }
    return mapNativeScanResult(
      res.data as Record<string, unknown>,
      Number((tier as Partial<AccessTierStatus>).totalCapacityBytes ?? 0)
    );
  },

  async findDuplicates(): Promise<DuplicateGroup[]> {
    if (!isNativeAndroid()) return mockBridge.findDuplicates();
    const res = await AeroCore.findDuplicates({
      jobId: `dups-${Date.now()}`,
      rootsJson: JSON.stringify(['/storage/emulated/0']),
      minBytes: 4096,
    });
    return mapNativeDuplicateGroups(Array.isArray(res.data) ? res.data : []);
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
    return { archivePath, archiveVerified: true, ...deleted };
  },

  startUsbLink(): Promise<UsbLinkStatus> {
    return mockBridge.startUsbLink();
  },

  stopUsbLink(): Promise<UsbLinkStatus> {
    return mockBridge.stopUsbLink();
  },

  async batchInstallApksSilent(
    apkPaths: string[]
  ): Promise<{ installed: number; failed: string[] }> {
    if (!isNativeAndroid()) return mockBridge.batchInstallApksSilent(apkPaths);
    return ShizukuBridge.batchInstallApksSilent({ apkPaths });
  },
};
