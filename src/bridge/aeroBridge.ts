import { mockBridge } from './mockBridge';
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

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
  };
}

export function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const cap = (window as unknown as CapacitorWindow).Capacitor;
  return typeof cap?.isNativePlatform === 'function' && cap.isNativePlatform();
}

export const aeroBridge = {
  isNativeAndroid,

  getTierStatus(): Promise<AccessTierStatus> {
    return mockBridge.getTierStatus();
  },

  requestPermissions(): Promise<AccessTierStatus> {
    return mockBridge.requestPermissions();
  },

  requestAllFilesAccess(): Promise<AccessTierStatus> {
    return mockBridge.requestAllFilesAccess();
  },

  requestShizukuPermission(): Promise<AccessTierStatus> {
    return mockBridge.requestShizukuPermission();
  },

  listLocalArchives(): Promise<ArchiveSummary[]> {
    return mockBridge.listLocalArchives();
  },

  startBackup(
    request: BackupJobRequest,
    onProgress?: ProgressCallback
  ): Promise<ArchiveSummary> {
    return mockBridge.startBackup(request, onProgress);
  },

  cancelJob(jobId: string): Promise<void> {
    return mockBridge.cancelJob(jobId);
  },

  inspectArchive(archivePath: string): Promise<ArchiveManifest> {
    return mockBridge.inspectArchive(archivePath);
  },

  verifyArchive(
    archivePath: string,
    onProgress?: ProgressCallback
  ): Promise<boolean> {
    return mockBridge.verifyArchive(archivePath, onProgress);
  },

  extractEntries(
    archivePath: string,
    entryPaths: string[],
    targetDir: string,
    onProgress?: ProgressCallback
  ): Promise<number> {
    return mockBridge.extractEntries(
      archivePath,
      entryPaths,
      targetDir,
      onProgress
    );
  },

  scanStorage(): Promise<StorageScanResult> {
    return mockBridge.scanStorage();
  },

  findDuplicates(): Promise<DuplicateGroup[]> {
    return mockBridge.findDuplicates();
  },

  verifyAndPurge(
    paths: string[],
    archivePath: string,
    onProgress?: ProgressCallback
  ): Promise<VerifyPurgeResult> {
    return mockBridge.verifyAndPurge(paths, archivePath, onProgress);
  },

  startUsbLink(): Promise<UsbLinkStatus> {
    return mockBridge.startUsbLink();
  },

  stopUsbLink(): Promise<UsbLinkStatus> {
    return mockBridge.stopUsbLink();
  },
};
