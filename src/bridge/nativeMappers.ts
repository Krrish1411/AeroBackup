import { APP_VERSION } from '../lib/version';
import type {
  AppStorageItem,
  ArchiveManifest,
  ArchiveSummary,
  CategoryBreakdown,
  DeviceStorageBreakdown,
  DuplicateGroup,
  FileItem,
  ManifestCategoryId,
  ManifestEntry,
  StorageScanResult,
} from './types';

type RawObj = Record<string, unknown>;

function str(obj: RawObj, snake: string, camel?: string, fallback = ''): string {
  const val = obj[snake] ?? (camel ? obj[camel] : undefined);
  return typeof val === 'string' ? val : fallback;
}

function num(obj: RawObj, snake: string, camel?: string, fallback = 0): number {
  const val = obj[snake] ?? (camel ? obj[camel] : undefined);
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function arr(obj: RawObj, snake: string, camel?: string): unknown[] {
  const val = obj[snake] ?? (camel ? obj[camel] : undefined);
  return Array.isArray(val) ? val : [];
}

function mapManifestEntry(raw: unknown): ManifestEntry {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as RawObj;
  const chunkHashes = arr(obj, 'chunk_hashes_hex', 'chunkHashesHex').filter(
    (v): v is string => typeof v === 'string'
  );
  return {
    archivePath: str(obj, 'archive_path', 'archivePath'),
    category: (str(obj, 'category', 'category', 'other') || 'other') as ManifestCategoryId,
    originalSize: num(obj, 'original_size', 'originalSize'),
    mtimeMs: num(obj, 'mtime_ms', 'mtimeMs'),
    fileBlake3Hex: str(obj, 'file_blake3_hex', 'fileBlake3Hex'),
    chunkHashesHex: chunkHashes,
  };
}

export function mapNativeManifest(raw: RawObj): ArchiveManifest {
  const tierRaw = num(raw, 'tier_used', 'tierUsed', 1);
  return {
    archiveId: str(raw, 'archive_id', 'archiveId'),
    createdUnixMs: num(raw, 'created_unix_ms', 'createdUnixMs'),
    appVersion: str(raw, 'app_version', 'appVersion', APP_VERSION),
    deviceModel: str(raw, 'device_model', 'deviceModel', 'Android Device'),
    androidSdk: num(raw, 'android_sdk', 'androidSdk', 35),
    tierUsed: tierRaw === 2 ? 2 : 1,
    totalOriginalBytes: num(raw, 'total_original_bytes', 'totalOriginalBytes'),
    totalStoredBytes: num(raw, 'total_stored_bytes', 'totalStoredBytes'),
    dedupSavedBytes: num(raw, 'dedup_saved_bytes', 'dedupSavedBytes'),
    jxlSavedBytes: num(raw, 'jxl_saved_bytes', 'jxlSavedBytes'),
    entryCount: num(raw, 'entry_count', 'entryCount'),
    baseArchiveId: str(raw, 'base_archive_id', 'baseArchiveId') || undefined,
    skippedUnchangedCount: num(raw, 'skipped_unchanged_count', 'skippedUnchangedCount') || undefined,
    entries: arr(raw, 'entries').map(mapManifestEntry),
  };
}

function mapFileItem(raw: unknown): FileItem {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as RawObj;
  return {
    path: str(obj, 'path'),
    name: str(obj, 'name'),
    sizeBytes: num(obj, 'size_bytes', 'sizeBytes'),
    mtimeMs: num(obj, 'mtime_ms', 'mtimeMs'),
    category: str(obj, 'category', 'category', 'Other'),
  };
}

function mapCategory(raw: unknown): CategoryBreakdown {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as RawObj;
  return {
    category: str(obj, 'category', 'category', 'Other'),
    bytes: num(obj, 'bytes'),
    fileCount: num(obj, 'file_count', 'fileCount'),
  };
}

function mapAppStorageItem(raw: unknown): AppStorageItem {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as RawObj;
  return {
    packageName: str(obj, 'packageName', 'packageName'),
    appName: str(obj, 'appName', 'appName'),
    isSystem: Boolean(obj.isSystem),
    apkBytes: num(obj, 'apkBytes', 'apkBytes'),
    dataBytes: num(obj, 'dataBytes', 'dataBytes'),
    cacheBytes: num(obj, 'cacheBytes', 'cacheBytes'),
    totalBytes: num(obj, 'totalBytes', 'totalBytes'),
    iconPath: str(obj, 'iconPath', 'iconPath') || undefined,
  };
}

export function mapDeviceStorageBreakdown(
  raw: RawObj | null | undefined
): DeviceStorageBreakdown | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  return {
    usableTotalBytes: num(raw, 'usableTotalBytes', 'usableTotalBytes'),
    physicalTotalBytes: num(raw, 'physicalTotalBytes', 'physicalTotalBytes'),
    systemPartitionBytes: num(raw, 'systemPartitionBytes', 'systemPartitionBytes'),
    actualUsedBytes: num(raw, 'actualUsedBytes', 'actualUsedBytes'),
    freeBytes: num(raw, 'freeBytes', 'freeBytes'),
    usageStatsGranted: Boolean(raw.usageStatsGranted),
    userAppsTotalBytes: num(raw, 'userAppsTotalBytes', 'userAppsTotalBytes'),
    userAppsApkBytes: num(raw, 'userAppsApkBytes', 'userAppsApkBytes'),
    userAppsDataBytes: num(raw, 'userAppsDataBytes', 'userAppsDataBytes'),
    userAppsCacheBytes: num(raw, 'userAppsCacheBytes', 'userAppsCacheBytes'),
    userAppCount: num(raw, 'userAppCount', 'userAppCount'),
    systemAppsTotalBytes: num(raw, 'systemAppsTotalBytes', 'systemAppsTotalBytes'),
    systemAppsCacheBytes: num(raw, 'systemAppsCacheBytes', 'systemAppsCacheBytes'),
    systemAppCount: num(raw, 'systemAppCount', 'systemAppCount'),
    totalAppCacheBytes: num(raw, 'totalAppCacheBytes', 'totalAppCacheBytes'),
    apps: arr(raw, 'apps').map(mapAppStorageItem),
  };
}

export function mapNativeScanResult(
  raw: RawObj,
  fallbackCapacityBytes: number,
  breakdown?: DeviceStorageBreakdown
): StorageScanResult {
  const oldApks = arr(raw, 'old_apks', 'oldApks').map(mapFileItem);
  const largestFiles = arr(raw, 'largest_files', 'largestFiles').map(mapFileItem);
  const messaging = (
    raw.messaging && typeof raw.messaging === 'object' ? raw.messaging : {}
  ) as RawObj;

  const sentBytes = num(messaging, 'sent_bytes', 'sentBytes');
  const receivedBytes = num(messaging, 'received_bytes', 'receivedBytes');
  const cacheStatusesBytes = num(
    messaging,
    'cache_statuses_bytes',
    'cacheStatusesBytes'
  );
  const messagingTelegramBytes = num(messaging, 'telegram_bytes', 'telegramBytes');
  const apkBytes = oldApks.reduce((sum, item) => sum + item.sizeBytes, 0);
  const rawSharedBytes = num(raw, 'total_used_bytes', 'totalUsedBytes');

  const totalCapacityBytes = Math.max(
    0,
    breakdown?.usableTotalBytes || fallbackCapacityBytes
  );
  const totalUsedBytes =
    breakdown && breakdown.actualUsedBytes > 0
      ? breakdown.actualUsedBytes
      : rawSharedBytes;
  const freeBytes =
    breakdown && breakdown.freeBytes > 0
      ? breakdown.freeBytes
      : Math.max(0, totalCapacityBytes - totalUsedBytes);

  const categories = arr(raw, 'categories').map(mapCategory);
  if (breakdown) {
    if (breakdown.userAppsTotalBytes > 0) {
      categories.push({
        category: 'Installed Apps',
        bytes: breakdown.userAppsTotalBytes,
        fileCount: breakdown.userAppCount,
      });
    }
    if (breakdown.systemAppsTotalBytes > 0) {
      categories.push({
        category: 'System Apps',
        bytes: breakdown.systemAppsTotalBytes,
        fileCount: breakdown.systemAppCount,
      });
    }
    const accountedBytes = categories.reduce((sum, c) => sum + c.bytes, 0);
    if (totalUsedBytes > accountedBytes) {
      categories.push({
        category: 'System & Protected Data',
        bytes: totalUsedBytes - accountedBytes,
        fileCount: 0,
      });
    }
  }
  categories.sort((a, b) => b.bytes - a.bytes);

  return {
    totalUsedBytes,
    totalCapacityBytes,
    freeBytes,
    physicalTotalBytes: breakdown?.physicalTotalBytes || totalCapacityBytes,
    systemPartitionBytes: breakdown?.systemPartitionBytes || 0,
    sharedFilesBytes: rawSharedBytes,
    usageStatsGranted: Boolean(breakdown?.usageStatsGranted),
    reclaimableBytes: num(
      raw,
      'reclaimable_bytes',
      'reclaimableBytes',
      apkBytes + sentBytes + cacheStatusesBytes
    ),
    categories,
    largestFiles,
    oldApks,
    emptyFolders: arr(raw, 'empty_folders', 'emptyFolders').filter(
      (v): v is string => typeof v === 'string'
    ),
    whatsappSentFiles: arr(raw, 'whatsapp_sent_files', 'whatsappSentFiles').map(
      mapFileItem
    ),
    whatsappSentBytes: num(raw, 'whatsapp_sent_bytes', 'whatsappSentBytes', sentBytes),
    whatsappReceivedBytes: num(
      raw,
      'whatsapp_received_bytes',
      'whatsappReceivedBytes',
      receivedBytes
    ),
    telegramBytes: num(
      raw,
      'telegram_bytes',
      'telegramBytes',
      messagingTelegramBytes ?? 0
    ),
    scannedAtMs: num(raw, 'scanned_at_ms', 'scannedAtMs', Date.now()),
    deviceBreakdown: breakdown,
  };
}

export function mapNativeDuplicateGroups(raw: unknown[]): DuplicateGroup[] {
  return raw.map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as RawObj;
    return {
      hashHex: str(obj, 'hash_hex', 'hashHex'),
      sizeBytes: num(obj, 'size_bytes', 'sizeBytes'),
      reclaimableBytes: num(obj, 'reclaimable_bytes', 'reclaimableBytes'),
      paths: arr(obj, 'paths').filter((v): v is string => typeof v === 'string'),
    };
  });
}

export function mapLocalArchiveSummary(raw: unknown): ArchiveSummary {
  const o = (raw && typeof raw === 'object' ? raw : {}) as RawObj;
  const filePath = typeof o.filePath === 'string' ? o.filePath : '';
  return {
    archiveId: typeof o.archiveId === 'string' && o.archiveId ? o.archiveId : filePath,
    fileName: typeof o.fileName === 'string' ? o.fileName : (filePath.split('/').pop() ?? ''),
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
}
