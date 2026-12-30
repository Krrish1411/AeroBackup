import { APP_VERSION } from '../lib/version';
import type {
  ArchiveManifest,
  ArchiveSummary,
  DuplicateGroup,
  StorageScanResult,
} from './types';

export const GB = 1024 * 1024 * 1024;
export const MB = 1024 * 1024;

export const SAMPLE_ARCHIVES: ArchiveSummary[] = [
  {
    archiveId: 'abk-20261228-pixel',
    fileName: 'AeroBackup-2026-12-28.aerobackup',
    filePath: '/storage/emulated/0/AeroBackup/AeroBackup-2026-12-28.aerobackup',
    createdUnixMs: 1766918400000,
    appVersion: APP_VERSION,
    deviceModel: 'Preview Android Device',
    androidSdk: 35,
    tierUsed: 1,
    totalOriginalBytes: Math.round(14.6 * GB),
    totalStoredBytes: Math.round(9.8 * GB),
    dedupSavedBytes: Math.round(1.9 * GB),
    jxlSavedBytes: Math.round(1.4 * GB),
    entryCount: 4820,
    verified: true,
  },
  {
    archiveId: 'abk-20261220-media',
    fileName: 'DCIM-Archive-Dec2026.aerobackup',
    filePath: '/storage/emulated/0/AeroBackup/DCIM-Archive-Dec2026.aerobackup',
    createdUnixMs: 1766227200000,
    appVersion: APP_VERSION,
    deviceModel: 'Preview Android Device',
    androidSdk: 35,
    tierUsed: 2,
    totalOriginalBytes: Math.round(8.2 * GB),
    totalStoredBytes: Math.round(6.1 * GB),
    dedupSavedBytes: Math.round(640 * MB),
    jxlSavedBytes: Math.round(1.1 * GB),
    entryCount: 1940,
    verified: true,
  },
];

export const SAMPLE_MANIFEST: ArchiveManifest = {
  archiveId: SAMPLE_ARCHIVES[0].archiveId,
  createdUnixMs: SAMPLE_ARCHIVES[0].createdUnixMs,
  appVersion: APP_VERSION,
  deviceModel: SAMPLE_ARCHIVES[0].deviceModel,
  androidSdk: 35,
  tierUsed: 1,
  totalOriginalBytes: SAMPLE_ARCHIVES[0].totalOriginalBytes,
  totalStoredBytes: SAMPLE_ARCHIVES[0].totalStoredBytes,
  dedupSavedBytes: SAMPLE_ARCHIVES[0].dedupSavedBytes,
  jxlSavedBytes: SAMPLE_ARCHIVES[0].jxlSavedBytes,
  entryCount: 4,
  entries: [
    {
      archivePath: 'meta/sms_threads.json',
      category: 'sms',
      originalSize: Math.round(2.4 * MB),
      mtimeMs: 1766918300000,
      fileBlake3Hex: 'a4c9f1e208b3771d91a04f5c23ee66d18a9120bc77ef43ab89120cd34ef56011',
      chunkHashesHex: ['a4c9f1e208b3771d91a04f5c23ee66d18a9120bc77ef43ab89120cd34ef56011'],
    },
    {
      archivePath: 'meta/contacts.vcf',
      category: 'contacts',
      originalSize: Math.round(480 * 1024),
      mtimeMs: 1766918305000,
      fileBlake3Hex: 'b8d102f499ca12e5770198de4512ab90cd34ef567890123456789abcdef01234',
      chunkHashesHex: ['b8d102f499ca12e5770198de4512ab90cd34ef567890123456789abcdef01234'],
    },
    {
      archivePath: 'DCIM/Camera/IMG_20261228_104512.jpg',
      category: 'photos',
      originalSize: Math.round(4.7 * MB),
      mtimeMs: 1766911512000,
      fileBlake3Hex: 'c9e233a511db23f6881209ef5623bc01de45fa67890123456789abcdef012345',
      chunkHashesHex: ['c9e233a511db23f6881209ef5623bc01de45fa67890123456789abcdef012345'],
    },
    {
      archivePath: 'Download/project-specs.pdf',
      category: 'docs',
      originalSize: Math.round(11.3 * MB),
      mtimeMs: 1766909000000,
      fileBlake3Hex: 'd0f344b622ec3407992310f06734cd12ef560b7890123456789abcdef0123456',
      chunkHashesHex: ['d0f344b622ec3407992310f06734cd12ef560b7890123456789abcdef0123456'],
    },
  ],
};

export function createSampleScanResult(): StorageScanResult {
  const sampleApps = [
    {
      packageName: 'com.whatsapp',
      appName: 'WhatsApp',
      isSystem: false,
      apkBytes: Math.round(145 * MB),
      dataBytes: Math.round(4.1 * GB),
      cacheBytes: Math.round(420 * MB),
      totalBytes: Math.round(145 * MB + 4.1 * GB + 420 * MB),
    },
    {
      packageName: 'com.android.chrome',
      appName: 'Chrome',
      isSystem: false,
      apkBytes: Math.round(210 * MB),
      dataBytes: Math.round(880 * MB),
      cacheBytes: Math.round(1.2 * GB),
      totalBytes: Math.round(210 * MB + 880 * MB + 1.2 * GB),
    },
    {
      packageName: 'org.telegram.messenger',
      appName: 'Telegram',
      isSystem: false,
      apkBytes: Math.round(115 * MB),
      dataBytes: Math.round(2.4 * GB),
      cacheBytes: Math.round(640 * MB),
      totalBytes: Math.round(115 * MB + 2.4 * GB + 640 * MB),
    },
    {
      packageName: 'com.google.android.youtube',
      appName: 'YouTube',
      isSystem: false,
      apkBytes: Math.round(180 * MB),
      dataBytes: Math.round(520 * MB),
      cacheBytes: Math.round(790 * MB),
      totalBytes: Math.round(180 * MB + 520 * MB + 790 * MB),
    },
    {
      packageName: 'com.google.android.gms',
      appName: 'Google Play Services',
      isSystem: true,
      apkBytes: Math.round(310 * MB),
      dataBytes: Math.round(620 * MB),
      cacheBytes: Math.round(180 * MB),
      totalBytes: Math.round(310 * MB + 620 * MB + 180 * MB),
    },
    {
      packageName: 'com.android.systemui',
      appName: 'System UI',
      isSystem: true,
      apkBytes: Math.round(95 * MB),
      dataBytes: Math.round(140 * MB),
      cacheBytes: Math.round(45 * MB),
      totalBytes: Math.round(95 * MB + 140 * MB + 45 * MB),
    },
  ];
  const userApps = sampleApps.filter((a) => !a.isSystem);
  const sysApps = sampleApps.filter((a) => a.isSystem);
  const userAppsTotalBytes = userApps.reduce((s, a) => s + a.totalBytes, 0);
  const systemAppsTotalBytes = sysApps.reduce((s, a) => s + a.totalBytes, 0);
  const userAppsCacheBytes = userApps.reduce((s, a) => s + a.cacheBytes, 0);
  const systemAppsCacheBytes = sysApps.reduce((s, a) => s + a.cacheBytes, 0);
  const actualUsedBytes = Math.round(74.2 * GB);
  const usableTotalBytes = Math.round(109.4 * GB);
  const physicalTotalBytes = Math.round(128 * GB);
  const systemPartitionBytes = physicalTotalBytes - usableTotalBytes;
  const freeBytes = usableTotalBytes - actualUsedBytes;

  return {
    totalUsedBytes: actualUsedBytes,
    totalCapacityBytes: usableTotalBytes,
    freeBytes,
    physicalTotalBytes,
    systemPartitionBytes,
    sharedFilesBytes: Math.round(52.4 * GB),
    usageStatsGranted: true,
    reclaimableBytes: Math.round(11.2 * GB),
    categories: [
      { category: 'Videos', bytes: Math.round(24.1 * GB), fileCount: 312 },
      { category: 'Photos', bytes: Math.round(18.6 * GB), fileCount: 5412 },
      { category: 'Installed Apps', bytes: userAppsTotalBytes, fileCount: userApps.length },
      { category: 'WhatsApp', bytes: Math.round(8.0 * GB), fileCount: 2540 },
      { category: 'Documents', bytes: Math.round(6.2 * GB), fileCount: 842 },
      { category: 'System & Protected Data', bytes: Math.round(4.6 * GB), fileCount: 0 },
      { category: 'APKs', bytes: Math.round(4.1 * GB), fileCount: 39 },
      { category: 'Telegram', bytes: Math.round(1.8 * GB), fileCount: 564 },
      { category: 'Archives', bytes: Math.round(1.2 * GB), fileCount: 14 },
      { category: 'System Apps', bytes: systemAppsTotalBytes, fileCount: sysApps.length },
    ],
    deviceBreakdown: {
      usableTotalBytes,
      physicalTotalBytes,
      systemPartitionBytes,
      actualUsedBytes,
      freeBytes,
      usageStatsGranted: true,
      userAppsTotalBytes,
      userAppsApkBytes: userApps.reduce((s, a) => s + a.apkBytes, 0),
      userAppsDataBytes: userApps.reduce((s, a) => s + a.dataBytes, 0),
      userAppsCacheBytes,
      userAppCount: userApps.length,
      systemAppsTotalBytes,
      systemAppsCacheBytes,
      systemAppCount: sysApps.length,
      totalAppCacheBytes: userAppsCacheBytes + systemAppsCacheBytes,
      apps: sampleApps,
    },
    largestFiles: [
      {
        path: '/storage/emulated/0/DCIM/Camera/VID_20261215_4K.mp4',
        name: 'VID_20261215_4K.mp4',
        sizeBytes: Math.round(1.9 * GB),
        mtimeMs: 1765780000000,
        category: 'Videos',
      },
      {
        path: '/storage/emulated/0/Download/linux-recovery.iso',
        name: 'linux-recovery.iso',
        sizeBytes: Math.round(1.4 * GB),
        mtimeMs: 1765000000000,
        category: 'Other',
      },
    ],
    oldApks: [
      {
        path: '/storage/emulated/0/Download/app-beta-old.apk',
        name: 'app-beta-old.apk',
        sizeBytes: Math.round(94 * MB),
        mtimeMs: 1762000000000,
        category: 'APKs',
      },
    ],
    emptyFolders: [
      '/storage/emulated/0/Download/tmp_extract',
      '/storage/emulated/0/Pictures/OldCache',
    ],
    whatsappSentFiles: [
      {
        path: '/storage/emulated/0/WhatsApp/Media/WhatsApp Video/Sent/VID-20261220-WA0004.mp4',
        name: 'VID-20261220-WA0004.mp4',
        sizeBytes: Math.round(62 * MB),
        mtimeMs: 1766200000000,
        category: 'WhatsApp/Telegram',
      },
      {
        path: '/storage/emulated/0/WhatsApp/Media/WhatsApp Images/Sent/IMG-20261218-WA0019.jpg',
        name: 'IMG-20261218-WA0019.jpg',
        sizeBytes: Math.round(4.2 * MB),
        mtimeMs: 1766000000000,
        category: 'WhatsApp/Telegram',
      },
    ],
    whatsappSentBytes: Math.round(3.7 * GB),
    whatsappReceivedBytes: Math.round(6.1 * GB),
    telegramBytes: Math.round(1.8 * GB),
    scannedAtMs: Date.now(),
  };
}

export const SAMPLE_DUPLICATES: DuplicateGroup[] = [
  {
    hashHex: 'f1a2b3c4d5e67890f1a2b3c4d5e67890f1a2b3c4d5e67890f1a2b3c4d5e67890',
    sizeBytes: Math.round(48 * MB),
    reclaimableBytes: Math.round(96 * MB),
    paths: [
      '/storage/emulated/0/DCIM/Camera/clip_01.mp4',
      '/storage/emulated/0/WhatsApp/Media/WhatsApp Video/Sent/clip_01.mp4',
      '/storage/emulated/0/Download/clip_01-copy.mp4',
    ],
  },
  {
    hashHex: '09a8b7c6d5e4321009a8b7c6d5e4321009a8b7c6d5e4321009a8b7c6d5e43210',
    sizeBytes: Math.round(6.4 * MB),
    reclaimableBytes: Math.round(6.4 * MB),
    paths: [
      '/storage/emulated/0/Pictures/Screenshots/shot_22.png',
      '/storage/emulated/0/Download/shot_22.png',
    ],
  },
];
