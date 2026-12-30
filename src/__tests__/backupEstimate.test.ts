import { describe, expect, it } from 'vitest';
import type { BackupCategoryId } from '../bridge/types';
import { estimateBackupBytes, isSpaceWarning } from '../lib/backupEstimate';

const MB = 1024 * 1024;
const SAMPLE_CATEGORIES = [
  { category: 'Photos', bytes: 500 * MB },
  { category: 'Videos', bytes: 1200 * MB },
  { category: 'Documents', bytes: 80 * MB },
  { category: 'Audio', bytes: 120 * MB },
  { category: 'WhatsApp', bytes: 350 * MB },
  { category: 'APKs', bytes: 200 * MB },
  { category: 'Other', bytes: 400 * MB },
  { category: 'Installed Apps', bytes: 900 * MB },
];

describe('backupEstimate', () => {
  it('sums all media, downloads, custom folders, app data, and metadata categories without double-counting Other', () => {
    const all: BackupCategoryId[] = [
      'photos',
      'videos',
      'docs',
      'downloads',
      'recordings',
      'whatsapp',
      'contacts',
      'calls',
      'calendar',
      'sms',
      'apks',
      'app_data',
      'custom_folders',
    ];

    const expected =
      500 * MB + // photos
      1200 * MB + // videos
      80 * MB + // docs
      400 * MB + // downloads + custom_folders (both map to Other, counted once)
      120 * MB + // recordings -> Audio
      350 * MB + // whatsapp
      2 * MB + // contacts
      2 * MB + // calls
      1 * MB + // calendar
      4 * MB + // sms
      200 * MB + // apks
      900 * MB; // app_data -> Installed Apps

    expect(estimateBackupBytes(all, SAMPLE_CATEGORIES)).toBe(expected);
  });

  it('triggers free-space warning strictly when estimated size exceeds 90% of free space', () => {
    expect(isSpaceWarning(899 * MB, 1000 * MB)).toBe(false);
    expect(isSpaceWarning(900 * MB, 1000 * MB)).toBe(false);
    expect(isSpaceWarning(901 * MB, 1000 * MB)).toBe(true);
    expect(isSpaceWarning(500 * MB, null)).toBe(false);
    expect(isSpaceWarning(500 * MB, 0)).toBe(false);
  });
});
