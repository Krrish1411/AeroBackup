import { describe, expect, it } from 'vitest';
import { mapNativeScanResult } from '../bridge/nativeMappers';

describe('mapNativeScanResult', () => {
  it('keeps telegram_bytes = 0 strictly as 0 without falling back to WhatsApp bytes', () => {
    const mapped = mapNativeScanResult(
      {
        total_used_bytes: 5000,
        categories: [{ category: 'WhatsApp', bytes: 5000, file_count: 10 }],
        messaging: {
          sent_bytes: 1000,
          received_bytes: 1000,
          voice_docs_bytes: 2000,
          cache_statuses_bytes: 1000,
          telegram_bytes: 0,
        },
        old_apks: [],
        largest_files: [],
        empty_folders: [],
        whatsapp_sent_files: [],
      },
      100000
    );

    expect(mapped.telegramBytes).toBe(0);
    expect(mapped.whatsappSentBytes).toBe(1000);
    expect(mapped.whatsappReceivedBytes).toBe(1000);
  });

  it('handles missing keys, snake_case, and camelCase cleanly', () => {
    const mapped = mapNativeScanResult(
      {
        totalUsedBytes: 4096,
        categories: [
          { category: 'Photos', bytes: 2048, fileCount: 3 },
          { category: 'Documents', bytes: 2048, file_count: 2 },
        ],
        messaging: {
          telegramBytes: 512,
        },
      },
      8192
    );

    expect(mapped.totalUsedBytes).toBe(4096);
    expect(mapped.totalCapacityBytes).toBe(8192);
    expect(mapped.freeBytes).toBe(4096);
    expect(mapped.telegramBytes).toBe(512);
    expect(mapped.categories).toHaveLength(2);
    expect(mapped.categories[0].fileCount).toBe(3);
    expect(mapped.categories[1].fileCount).toBe(2);
    expect(mapped.oldApks).toEqual([]);
    expect(mapped.emptyFolders).toEqual([]);
  });
});
