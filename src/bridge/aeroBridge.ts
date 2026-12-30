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
import {
  createArchiveFromPathsNative,
  deleteVerifiedPathsNative,
} from './purgeBridge';
import type {
  AccessTierStatus,
  ArchiveManifest,
  ArchiveSummary,
  BackupJobRequest,
  DuplicateGroup,
  EngineInfo,
  PcLinkMode,
  ProgressCallback,
  StorageScanResult,
  UsbLinkStatus,
  VerifyPurgeResult,
} from './types';

export { isNativeAndroid, setNativeStatusBarStyle };

export const aeroBridge = {
  isNativeAndroid,
  setNativeStatusBarStyle,

  async getEngineInfo(): Promise<EngineInfo> {
    if (!isNativeAndroid()) return mockBridge.getEngineInfo();
    try {
      const res = await AeroCore.getEngineInfo();
      const version = typeof res.data === 'string' && res.data ? res.data : APP_VERSION;
      return { version, jxlAvailable: true, encryption: 'XChaCha20-Poly1305' };
    } catch {
      return { version: APP_VERSION, jxlAvailable: false, encryption: 'XChaCha20-Poly1305' };
    }
  },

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
      ...(request.passphrase ? { passphrase: request.passphrase } : {}),
      ...(request.baseArchivePath ? { base_archive_path: request.baseArchivePath } : {}),
      ...(request.basePassphrase ? { base_passphrase: request.basePassphrase } : {}),
    });
    try {
      const res = await withProgressListener(jobId, onProgress, () =>
        AeroCore.createArchive({
          jobId,
          entriesJson: JSON.stringify(combined),
          outputFileName: request.outputFileName,
          optionsJson,
          passphrase: request.passphrase,
          baseArchivePath: request.baseArchivePath,
          basePassphrase: request.basePassphrase,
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

  async inspectArchive(archivePath: string, passphrase?: string): Promise<ArchiveManifest> {
    if (!isNativeAndroid()) return mockBridge.inspectArchive(archivePath, passphrase);
    const res = await AeroCore.inspectArchive({ archivePath, passphrase });
    if (!res.data || typeof res.data !== 'object') {
      throw new Error('Empty manifest response');
    }
    return mapNativeManifest(res.data as Record<string, unknown>);
  },

  async verifyArchive(
    archivePath: string,
    onProgress?: ProgressCallback,
    passphrase?: string
  ): Promise<boolean> {
    if (!isNativeAndroid()) return mockBridge.verifyArchive(archivePath, onProgress, passphrase);
    const jobId = `verify-${Date.now()}`;
    const res = await withProgressListener(jobId, onProgress, () =>
      AeroCore.verifyArchive({ jobId, archivePath, passphrase })
    );
    return Boolean(((res.data ?? {}) as Record<string, unknown>).ok);
  },

  async extractEntries(
    archivePath: string,
    entryPaths: string[],
    targetDir: string,
    onProgress?: ProgressCallback,
    passphrase?: string
  ): Promise<number> {
    if (!isNativeAndroid()) {
      return mockBridge.extractEntries(archivePath, entryPaths, targetDir, onProgress, passphrase);
    }
    const jobId = `extract-${Date.now()}`;
    const res = await withProgressListener(jobId, onProgress, () =>
      AeroCore.extractEntries({
        jobId,
        archivePath,
        selectedJson: JSON.stringify(entryPaths),
        destDir: targetDir,
        passphrase,
      })
    );
    return res.data ?? 0;
  },

  async scanStorage(jobId?: string): Promise<StorageScanResult> {
    if (!isNativeAndroid()) return mockBridge.scanStorage();
    const [tier, rawBreakdown, res] = await Promise.all([
      AndroidData.getTierStatus().catch(() => ({})),
      AndroidData.getDeviceStorageBreakdown().catch(() => null),
      AeroCore.scanStorage({
        jobId: jobId || `scan-${Date.now()}`,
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

  async findDuplicates(jobId?: string): Promise<DuplicateGroup[]> {
    if (!isNativeAndroid()) return mockBridge.findDuplicates();
    const res = await AeroCore.findDuplicates({
      jobId: jobId || `dups-${Date.now()}`,
      rootsJson: JSON.stringify(['/storage/emulated/0']),
      minBytes: 4096,
    });
    return mapNativeDuplicateGroups(Array.isArray(res.data) ? res.data : []);
  },

  deleteVerifiedPaths: deleteVerifiedPathsNative,
  createArchiveFromPaths: createArchiveFromPathsNative,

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

  startUsbLink(mode: PcLinkMode = 'usb'): Promise<UsbLinkStatus> {
    if (!isNativeAndroid()) return mockBridge.startUsbLink(mode);
    return UsbLink.startUsbLink({ mode });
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
