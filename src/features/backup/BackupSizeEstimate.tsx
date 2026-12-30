import { useMemo } from 'react';
import type { BackupCategoryId } from '../../bridge/types';
import { formatBytes } from '../../lib/formatBytes';
import { useCleanerStore } from '../../store/useCleanerStore';

const CATEGORY_MAP: Partial<Record<BackupCategoryId, string>> = {
  photos: 'Photos',
  videos: 'Videos',
  docs: 'Documents',
  whatsapp: 'WhatsApp',
  apks: 'APKs',
  recordings: 'Audio',
};

export function BackupSizeEstimate({ selected }: { selected: BackupCategoryId[] }) {
  const scanResult = useCleanerStore((s) => s.scanResult);

  const estimatedBytes = useMemo(() => {
    if (!scanResult || selected.length === 0) return null;
    const byCat = new Map<string, number>();
    for (const c of scanResult.categories) {
      byCat.set(c.category, c.bytes);
    }
    let total = 0;
    for (const id of selected) {
      const label = CATEGORY_MAP[id];
      if (label) total += byCat.get(label) ?? 0;
    }
    return total;
  }, [scanResult, selected]);

  if (estimatedBytes === null || estimatedBytes <= 0) return null;

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs">
      <span className="text-[var(--ink-secondary)]">
        Estimated backup size <span className="text-[11px] text-[var(--ink-muted)]">(based on last scan)</span>
      </span>
      <span className="font-mono-tech tabular-nums font-semibold text-[var(--ink-primary)]">
        ~{formatBytes(estimatedBytes)}
      </span>
    </div>
  );
}
