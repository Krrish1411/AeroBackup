import type { BackupCategoryId } from '../bridge/types';

const CATEGORY_MAP: Partial<Record<BackupCategoryId, string>> = {
  photos: 'Photos',
  videos: 'Videos',
  docs: 'Documents',
  downloads: 'Other',
  whatsapp: 'WhatsApp',
  apks: 'APKs',
  recordings: 'Audio',
  custom_folders: 'Other',
  app_data: 'Installed Apps',
};

const METADATA_ESTIMATE_BYTES: Partial<Record<BackupCategoryId, number>> = {
  contacts: 2 * 1024 * 1024,
  calls: 2 * 1024 * 1024,
  calendar: 1024 * 1024,
  sms: 4 * 1024 * 1024,
};

export function estimateBackupBytes(
  selected: BackupCategoryId[],
  categories: { category: string; bytes: number }[]
): number {
  const byCat = new Map<string, number>();
  for (const c of categories) byCat.set(c.category, c.bytes);
  const countedCats = new Set<string>();
  let total = 0;
  for (const id of selected) {
    const label = CATEGORY_MAP[id];
    if (label && !countedCats.has(label)) {
      countedCats.add(label);
      total += byCat.get(label) ?? 0;
    } else if (!label) {
      total += METADATA_ESTIMATE_BYTES[id] ?? 0;
    }
  }
  return total;
}

export function isSpaceWarning(estimatedBytes: number, deviceFreeBytes: number | null): boolean {
  return deviceFreeBytes !== null && deviceFreeBytes > 0 && estimatedBytes > deviceFreeBytes * 0.9;
}
