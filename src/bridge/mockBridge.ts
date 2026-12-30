import { APP_VERSION } from '../lib/version';
import {
  GB,
  MB,
  SAMPLE_ARCHIVES,
  SAMPLE_DUPLICATES,
  SAMPLE_MANIFEST,
  createSampleScanResult,
} from './mockData';
import { cancelledJobs, simulateTicks } from './mockHelpers';
import type {
  AccessTierStatus,
  ArchiveManifest,
  ArchiveSummary,
  BackupJobRequest,
  DuplicateGroup,
  PcLinkMode,
  ProgressCallback,
  StorageScanResult,
  UsbLinkStatus,
  VerifyPurgeResult,
} from './types';

let mockTier: AccessTierStatus = {
  tier1Granted: true,
  allFilesGranted: true,
  smsGranted: true,
  callsGranted: true,
  contactsGranted: true,
  shizukuInstalled: true,
  shizukuGranted: false,
  activeTier: 1,
  deviceModel: 'Preview Android Device',
  androidSdk: 35,
  totalCapacityBytes: 128 * GB,
  usedBytes: Math.round(74.2 * GB),
};

let mockUsb: UsbLinkStatus = {
  running: false,
  mode: 'usb',
  host: '127.0.0.1',
  url: '',
  port: 47821,
  pin: '482913',
  adbCommand: 'adb forward tcp:47821 tcp:47821',
  activeTransfers: 0,
};

export const mockBridge = {
  async getEngineInfo(): Promise<{ version: string; jxlAvailable: boolean; encryption: string }> {
    return {
      version: APP_VERSION,
      jxlAvailable: true,
      encryption: 'XChaCha20-Poly1305',
    };
  },

  async getTierStatus(): Promise<AccessTierStatus> {
    return { ...mockTier };
  },

  async requestPermissions(): Promise<AccessTierStatus> {
    mockTier = {
      ...mockTier,
      tier1Granted: true,
      smsGranted: true,
      callsGranted: true,
      contactsGranted: true,
    };
    return { ...mockTier };
  },

  async requestAllFilesAccess(): Promise<AccessTierStatus> {
    mockTier = { ...mockTier, allFilesGranted: true };
    return { ...mockTier };
  },

  async requestShizukuPermission(): Promise<AccessTierStatus> {
    mockTier = {
      ...mockTier,
      shizukuInstalled: true,
      shizukuGranted: true,
      activeTier: 2,
    };
    return { ...mockTier };
  },

  async listLocalArchives(): Promise<ArchiveSummary[]> {
    return SAMPLE_ARCHIVES.map((item) => ({ ...item }));
  },

  async startBackup(
    request: BackupJobRequest,
    onProgress?: ProgressCallback
  ): Promise<ArchiveSummary> {
    const jobId = `mock-backup-${Date.now()}`;
    const totalBytes = Math.round(2.4 * GB);
    const items = request.categories.length
      ? request.categories.map((cat) => `Packing ${cat}...`)
      : ['Packing selected files...'];
    const result = await simulateTicks(jobId, totalBytes, 'packing', items, onProgress);
    if (result.stage === 'cancelled') {
      throw new Error('Job cancelled');
    }
    const fileName = request.outputFileName || 'AeroBackup-Preview.aerobackup';
    return {
      archiveId: jobId,
      fileName,
      filePath: `/storage/emulated/0/AeroBackup/${fileName}`,
      createdUnixMs: Date.now(),
      appVersion: APP_VERSION,
      deviceModel: 'Preview Android Device',
      androidSdk: 35,
      tierUsed: mockTier.activeTier,
      totalOriginalBytes: totalBytes,
      totalStoredBytes: Math.round(totalBytes * 0.68),
      dedupSavedBytes: Math.round(totalBytes * 0.12),
      jxlSavedBytes: request.enableLosslessJxl ? Math.round(totalBytes * 0.11) : 0,
      entryCount: 412,
      verified: true,
    };
  },

  async cancelJob(jobId: string): Promise<void> {
    cancelledJobs.add(jobId);
  },

  async inspectArchive(archivePath: string, _passphrase?: string): Promise<ArchiveManifest> {
    void _passphrase;
    const match = SAMPLE_ARCHIVES.find((a) => a.filePath === archivePath);
    return {
      ...SAMPLE_MANIFEST,
      archiveId: match?.archiveId ?? SAMPLE_MANIFEST.archiveId,
      entries: SAMPLE_MANIFEST.entries.map((e) => ({
        ...e,
        chunkHashesHex: [...e.chunkHashesHex],
      })),
    };
  },

  async verifyArchive(
    archivePath: string,
    onProgress?: ProgressCallback,
    _passphrase?: string
  ): Promise<boolean> {
    void _passphrase;
    const result = await simulateTicks(
      `mock-verify-${Date.now()}`,
      Math.round(9.8 * GB),
      'verifying',
      [
        `Checking footer for ${archivePath.split('/').pop() ?? 'archive'}`,
        'Verifying BLAKE3 digests...',
      ],
      onProgress
    );
    return result.stage === 'complete';
  },

  async extractEntries(
    _archivePath: string,
    entryPaths: string[],
    _targetDir: string,
    onProgress?: ProgressCallback,
    _passphrase?: string
  ): Promise<number> {
    void _passphrase;
    const result = await simulateTicks(
      `mock-extract-${Date.now()}`,
      Math.max(1, entryPaths.length) * Math.round(4 * MB),
      'extracting',
      entryPaths.length ? entryPaths : ['Restoring archive entries...'],
      onProgress
    );
    if (result.stage === 'cancelled') {
      throw new Error('Job cancelled');
    }
    return entryPaths.length;
  },

  async scanStorage(): Promise<StorageScanResult> {
    return createSampleScanResult();
  },

  async findDuplicates(): Promise<DuplicateGroup[]> {
    return SAMPLE_DUPLICATES.map((g) => ({ ...g, paths: [...g.paths] }));
  },

  async verifyAndPurge(
    paths: string[],
    archivePath: string,
    onProgress?: ProgressCallback
  ): Promise<VerifyPurgeResult> {
    const result = await simulateTicks(
      `mock-purge-${Date.now()}`,
      Math.max(1, paths.length) * Math.round(24 * MB),
      'purging',
      ['Verifying archive checksum...', 'Removing verified originals...'],
      onProgress
    );
    if (result.stage === 'cancelled') {
      throw new Error('Job cancelled');
    }
    return {
      archivePath,
      archiveVerified: true,
      purgedCount: paths.length,
      reclaimedBytes: paths.length * Math.round(24 * MB),
      failedPaths: [],
    };
  },

  async startUsbLink(mode: PcLinkMode = 'usb'): Promise<UsbLinkStatus> {
    const host = mode === 'wifi' ? '192.168.1.42' : '127.0.0.1';
    mockUsb = {
      running: true,
      mode,
      host,
      url: `http://${host}:47821/`,
      port: 47821,
      pin: String(Math.floor(100000 + Math.random() * 900000)),
      adbCommand: 'adb forward tcp:47821 tcp:47821',
      activeTransfers: 0,
    };
    return { ...mockUsb };
  },

  async stopUsbLink(): Promise<UsbLinkStatus> {
    mockUsb = { ...mockUsb, running: false, activeTransfers: 0 };
    return { ...mockUsb };
  },

  async getUsbLinkStatus(): Promise<UsbLinkStatus> {
    return { ...mockUsb };
  },

  async batchInstallApksSilent(
    apkPaths: string[]
  ): Promise<{ installed: number; failed: string[] }> {
    return { installed: apkPaths.length, failed: [] };
  },

  async createArchiveFromPaths(
    paths: string[],
    outputFileName: string,
    _compressionLevel: 1 | 6 | 12,
    enableLosslessJxl: boolean,
    onProgress?: ProgressCallback
  ): Promise<ArchiveSummary> {
    const jobId = `mock-purge-archive-${Date.now()}`;
    const totalBytes = Math.max(1, paths.length) * Math.round(24 * MB);
    const items = paths.length ? paths.slice(0, 6) : ['Packing selected paths...'];
    const result = await simulateTicks(jobId, totalBytes, 'packing', items, onProgress);
    if (result.stage === 'cancelled') {
      throw new Error('Job cancelled');
    }
    return {
      archiveId: jobId,
      fileName: outputFileName,
      filePath: `/storage/emulated/0/AeroBackup/${outputFileName}`,
      createdUnixMs: Date.now(),
      appVersion: APP_VERSION,
      deviceModel: 'Preview Android Device',
      androidSdk: 35,
      tierUsed: mockTier.activeTier,
      totalOriginalBytes: totalBytes,
      totalStoredBytes: Math.round(totalBytes * 0.72),
      dedupSavedBytes: Math.round(totalBytes * 0.1),
      jxlSavedBytes: enableLosslessJxl ? Math.round(totalBytes * 0.08) : 0,
      entryCount: paths.length,
      verified: true,
    };
  },

  async deletePaths(paths: string[]): Promise<{
    purgedCount: number;
    reclaimedBytes: number;
    failedPaths: string[];
  }> {
    return { purgedCount: paths.length, reclaimedBytes: 0, failedPaths: [] };
  },

  async deleteArchive(archivePath: string): Promise<{ deleted: boolean }> {
    void archivePath;
    return { deleted: true };
  },

  async pickExternalArchive(): Promise<{
    cancelled: boolean;
    fileName?: string;
    filePath?: string;
  }> {
    return { cancelled: true };
  },

  async promptInstallApk(apkPath: string): Promise<{ launched: boolean }> {
    void apkPath;
    return { launched: true };
  },

  async restoreAppDataFolders(
    extractedDir: string
  ): Promise<{ restoredBuckets: number }> {
    void extractedDir;
    return { restoredBuckets: 0 };
  },

  async openUsageAccessSettings(): Promise<{ usageStatsGranted: boolean }> {
    mockTier = { ...mockTier, usageStatsGranted: true };
    return { usageStatsGranted: true };
  },

  async openAppInfoSettings(packageName: string): Promise<{ launched: boolean }> {
    void packageName;
    return { launched: true };
  },
};
