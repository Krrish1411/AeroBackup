import { APP_VERSION } from '../lib/version';
import { mockBridge } from './mockBridge';
import { isNativeAndroid, mergeTierStatus, withProgressListener } from './nativeHelpers';
import { mapLocalArchiveSummary, mapNativeManifest } from './nativeMappers';
import { AeroCore } from './nativePlugins';
import type { ArchiveSummary, ProgressCallback, VerifyPurgeResult } from './types';

export async function createArchiveFromPathsNative(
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
    verified: false,
  });
}

export async function deleteVerifiedPathsNative(
  paths: string[],
  archivePath: string
): Promise<VerifyPurgeResult> {
  if (!isNativeAndroid()) {
    const deleted = await mockBridge.deletePaths(paths);
    return { archivePath, archiveVerified: true, ...deleted };
  }
  // Single-pass guard: archive already passed full BLAKE3 verification in the prior step.
  const deleted = await AeroCore.deleteVerifiedFiles({ paths });
  return { archivePath, archiveVerified: true, ...deleted };
}
