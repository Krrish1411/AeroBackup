export interface AccessTierStatus {
  tier1Granted: boolean;
  allFilesGranted: boolean;
  smsGranted: boolean;
  callsGranted: boolean;
  contactsGranted: boolean;
  calendarGranted?: boolean;
  shizukuInstalled: boolean;
  shizukuGranted: boolean;
  activeTier: 1 | 2;
  deviceModel?: string;
  androidSdk?: number;
  totalCapacityBytes?: number;
  usedBytes?: number;
  freeBytes?: number;
  usageStatsGranted?: boolean;
}

export type BackupCategoryId =
  | 'sms'
  | 'calls'
  | 'contacts'
  | 'calendar'
  | 'photos'
  | 'videos'
  | 'recordings'
  | 'whatsapp'
  | 'docs'
  | 'downloads'
  | 'custom_folders'
  | 'apks'
  | 'app_blueprint'
  | 'app_data';

export type ManifestCategoryId = BackupCategoryId | 'other';

export interface BiometricAvailability {
  available: boolean;
  enrolled: boolean;
  reason: string;
}

export interface BackupJobRequest {
  categories: BackupCategoryId[];
  compressionLevel: 1 | 6 | 12;
  enableLosslessJxl: boolean;
  outputFileName: string;
  customFolders?: string[];
  passphrase?: string;
  baseArchivePath?: string;
  basePassphrase?: string;
}

export interface EngineInfo {
  version: string;
  jxlAvailable: boolean;
  encryption: string;
}

export type JobStage =
  | 'preparing'
  | 'collecting'
  | 'packing'
  | 'verifying'
  | 'extracting'
  | 'purging'
  | 'complete'
  | 'cancelled'
  | 'error';

export interface JobProgressEvent {
  jobId: string;
  stage: JobStage;
  currentItem: string;
  processedBytes: number;
  totalBytes: number;
  storedBytes: number;
  speedBytesPerSec: number;
  percent: number;
  done: boolean;
  error?: string;
}

export interface ArchiveSummary {
  archiveId: string;
  fileName: string;
  filePath: string;
  createdUnixMs: number;
  appVersion: string;
  deviceModel: string;
  androidSdk: number;
  tierUsed: 1 | 2;
  totalOriginalBytes: number;
  totalStoredBytes: number;
  dedupSavedBytes: number;
  jxlSavedBytes: number;
  entryCount: number;
  verified: boolean;
}

export interface ManifestEntry {
  archivePath: string;
  category: ManifestCategoryId;
  originalSize: number;
  mtimeMs: number;
  fileBlake3Hex: string;
  chunkHashesHex: string[];
}

export interface ArchiveManifest {
  archiveId: string;
  createdUnixMs: number;
  appVersion: string;
  deviceModel: string;
  androidSdk: number;
  tierUsed: 1 | 2;
  totalOriginalBytes: number;
  totalStoredBytes: number;
  dedupSavedBytes: number;
  jxlSavedBytes: number;
  entryCount: number;
  baseArchiveId?: string;
  skippedUnchangedCount?: number;
  entries: ManifestEntry[];
}

export interface CategoryBreakdown {
  category: string;
  bytes: number;
  fileCount: number;
}

export interface FileItem {
  path: string;
  name: string;
  sizeBytes: number;
  mtimeMs: number;
  category: string;
}

export interface DuplicateGroup {
  hashHex: string;
  sizeBytes: number;
  reclaimableBytes: number;
  paths: string[];
}

export interface AppStorageItem {
  packageName: string;
  appName: string;
  isSystem: boolean;
  apkBytes: number;
  dataBytes: number;
  cacheBytes: number;
  totalBytes: number;
  iconPath?: string;
}

export interface DeviceStorageBreakdown {
  usableTotalBytes: number;
  physicalTotalBytes: number;
  systemPartitionBytes: number;
  actualUsedBytes: number;
  freeBytes: number;
  usageStatsGranted: boolean;
  userAppsTotalBytes: number;
  userAppsApkBytes: number;
  userAppsDataBytes: number;
  userAppsCacheBytes: number;
  userAppCount: number;
  systemAppsTotalBytes: number;
  systemAppsCacheBytes: number;
  systemAppCount: number;
  totalAppCacheBytes: number;
  apps: AppStorageItem[];
}

export interface StorageScanResult {
  totalUsedBytes: number;
  totalCapacityBytes: number;
  freeBytes: number;
  physicalTotalBytes: number;
  systemPartitionBytes: number;
  sharedFilesBytes: number;
  usageStatsGranted: boolean;
  reclaimableBytes: number;
  categories: CategoryBreakdown[];
  largestFiles: FileItem[];
  oldApks: FileItem[];
  emptyFolders: string[];
  whatsappSentFiles: FileItem[];
  whatsappSentBytes: number;
  whatsappReceivedBytes: number;
  telegramBytes: number;
  scannedAtMs: number;
  deviceBreakdown?: DeviceStorageBreakdown;
}

export interface VerifyPurgeResult {
  archivePath: string;
  archiveVerified: boolean;
  purgedCount: number;
  reclaimedBytes: number;
  failedPaths: string[];
}

export type PcLinkMode = 'wifi' | 'usb';

export interface UsbLinkStatus {
  running: boolean;
  mode?: PcLinkMode;
  host?: string;
  url?: string;
  port: number;
  pin: string;
  adbCommand: string;
  activeTransfers: number;
}

export type RestoreMode = 'system' | 'folder';
export type RestoreConflictPolicy = 'skip' | 'rename' | 'overwrite';

export interface SystemRestoreSummary {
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
}

export type ProgressCallback = (event: JobProgressEvent) => void;
