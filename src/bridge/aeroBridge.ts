import { APP_VERSION } from '../lib/version';
import { mockBridge } from './mockBridge';
import {
  isNativeAndroid,
  mergeTierStatus,
  parseJsonArray,
  setNativeStatusBarStyle,
  withProgressListener,
} from './nativeHelpers';
import {
  mapDeviceStorageBreakdown,
  mapLocalArchiveSummary,
  mapNativeDuplicateGroups,
  mapNativeManifest,
  mapNativeScanResult,
} from './nativeMappers';
import { AeroCore, AndroidData, ShizukuBridge, UsbLink } from './nativePlugins';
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

export { isNativeAndroid, setNativeStatusBarStyle };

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
    return rawList.map(mapLocalArchiveSummary);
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
      customFolders: request.customFolders,
    });
    const combined = parseJsonArray(staged.entriesJson);

    if (request.categories.includes('app_data') && tier.shizukuGranted) {
      const shizukuStaged = await ShizukuBridge.stageAppDataFolders({
        jobId,
        packages: [],
      }).catch(() => ({ entriesJson: '[]' }));
      combined.push(...parseJsonArray(shizukuStaged.entriesJson));
    }
    if (request.categories.includes('sms') && tier.shizukuGranted) {
      const smsStaged = await ShizukuBridge.stageSmsHistory({ jobId }).catch(() => ({
        entriesJson: '[]',
      }));
      combined.push(...parseJsonArray(smsStaged.entriesJson));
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
      return mapLocalArchiveSummary({
        ...manifest,
        archiveId: manifest.archiveId || jobId,
        fileName: request.outputFileName,
        filePath: `/storage/emulated/0/AeroBackup/${request.outputFileName}`,
        createdUnixMs: manifest.createdUnixMs || Date.now(),
        verified: false,
      });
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
    const [tier, rawBreakdown, res] = await Promise.all([
      AndroidData.getTierStatus().catch(() => ({})),
      AndroidData.getDeviceStorageBreakdown().catch(() => null),
      AeroCore.scanStorage({
        jobId: `scan-${Date.now()}`,
        rootsJson: JSON.stringify(['/storage/emulated/0']),
      }),
    ]);
    if (!res.data || typeof res.data !== 'object') {
      throw new Error('Empty scan response');
    }
    const breakdown = mapDeviceStorageBreakdown(rawBreakdown);
    return mapNativeScanResult(
      res.data as Record<string, unknown>,
      Number((tier as Partial<AccessTierStatus>).totalCapacityBytes ?? 0),
      breakdown
    );
  },

  async openUsageAccessSettings(): Promise<{ usageStatsGranted: boolean }> {
    if (!isNativeAndroid()) return mockBridge.openUsageAccessSettings();
    return AndroidData.openUsageAccessSettings();
  },

  async openAppInfoSettings(packageName: string): Promise<{ launched: boolean }> {
    if (!isNativeAndroid()) return mockBridge.openAppInfoSettings(packageName);
    return AndroidData.openAppInfoSettings({ packageName });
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
    if (!isNativeAndroid()) return mockBridge.startUsbLink();
    return UsbLink.startUsbLink();
  },

  stopUsbLink(): Promise<UsbLinkStatus> {
    if (!isNativeAndroid()) return mockBridge.stopUsbLink();
    return UsbLink.stopUsbLink();
  },

  getUsbLinkStatus(): Promise<UsbLinkStatus> {
    if (!isNativeAndroid()) return mockBridge.getUsbLinkStatus();
    return UsbLink.getUsbLinkStatus();
  },

  async batchInstallApksSilent(
    apkPaths: string[]
  ): Promise<{ installed: number; failed: string[] }> {
    if (!isNativeAndroid()) return mockBridge.batchInstallApksSilent(apkPaths);
    return ShizukuBridge.batchInstallApksSilent({ apkPaths });
  },

  async createArchiveFromPaths(
    paths: string[],
    outputFileName: string,
    compressionLevel: 1 | 6 | 12,
    enableLosslessJxl: boolean,
    onProgress?: ProgressCallback
  ): Promise<ArchiveSummary> {
    if (!isNativeAndroid()) {
      return mockBridge.createArchiveFromPaths(
        paths,
        outputFileName,
        compressionLevel,
        enableLosslessJxl,
        onProgress
      );
    }
    const jobId = `purge-${Date.now()}`;
    const tier = await mergeTierStatus();
    const entries = paths
      .filter((p) => p.length > 0)
      .map((sourcePath) => ({
        source_path: sourcePath,
        archive_path: `purged/${sourcePath.replace(/^\/storage\/emulated\/0\/?/, '')}`,
        category: 'other',
      }));
    const optionsJson = JSON.stringify({
      compression_level: compressionLevel,
      enable_lossless_jxl: enableLosslessJxl,
      device_model: tier.deviceModel ?? 'Android Device',
      android_sdk: tier.androidSdk ?? 35,
      tier_used: tier.activeTier,
      app_version: APP_VERSION,
    });
    const res = await withProgressListener(jobId, onProgress, () =>
      AeroCore.createArchive({
        jobId,
        entriesJson: JSON.stringify(entries),
        outputFileName,
        optionsJson,
      })
    );
    const manifest = mapNativeManifest((res.data ?? {}) as Record<string, unknown>);
    return mapLocalArchiveSummary({
      ...manifest,
      fileName: outputFileName,
      filePath: `/storage/emulated/0/AeroBackup/${outputFileName}`,
      verified: true,
    });
  },

  async deletePaths(paths: string[]): Promise<{
    purgedCount: number;
    reclaimedBytes: number;
    failedPaths: string[];
  }> {
    if (!isNativeAndroid()) return mockBridge.deletePaths(paths);
    return AeroCore.deleteVerifiedFiles({ paths });
  },

  async deleteArchive(archivePath: string): Promise<{ deleted: boolean }> {
    if (!isNativeAndroid()) return mockBridge.deleteArchive(archivePath);
    return AeroCore.deleteArchive({ archivePath });
  },

  async pickExternalArchive(): Promise<{
    cancelled: boolean;
    fileName?: string;
    filePath?: string;
  }> {
    if (!isNativeAndroid()) return mockBridge.pickExternalArchive();
    return AndroidData.pickExternalArchive();
  },

  async promptInstallApk(apkPath: string): Promise<{ launched: boolean }> {
    if (!isNativeAndroid()) return mockBridge.promptInstallApk(apkPath);
    return AndroidData.promptInstallApk({ apkPath });
  },

  async restoreAppDataFolders(
    extractedDir: string
  ): Promise<{ restoredBuckets: number }> {
    if (!isNativeAndroid()) return mockBridge.restoreAppDataFolders(extractedDir);
    return ShizukuBridge.restoreAppDataFolders({ extractedDir });
  },
};
