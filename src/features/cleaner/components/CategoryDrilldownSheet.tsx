import { useMemo, useState } from 'react';
import { Check, Eye, X } from 'lucide-react';
import type { FileItem, StorageScanResult } from '../../../bridge/types';
import { FilePreviewSheet } from '../../../components/FilePreviewSheet';
import { formatBytes, middleTruncate } from '../../../lib/formatBytes';
import { useCleanerStore } from '../../../store/useCleanerStore';

interface CategoryDrilldownSheetProps {
  category: string | null;
  scanResult: StorageScanResult;
  onClose: () => void;
}

export function CategoryDrilldownSheet({
  category,
  scanResult,
  onClose,
}: CategoryDrilldownSheetProps) {
  const selected = useCleanerStore((s) => s.selectedPathsForPurge);
  const togglePath = useCleanerStore((s) => s.togglePath);
  const [previewItem, setPreviewItem] = useState<FileItem | null>(null);

  const items = useMemo(() => {
    if (!category) return [];
    const seen = new Set<string>();
    const all: FileItem[] = [
      ...scanResult.largestFiles,
      ...scanResult.oldApks,
      ...scanResult.whatsappSentFiles,
    ];
    return all.filter((f) => {
      if (seen.has(f.path)) return false;
      const lower = f.path.toLowerCase();
      const catMatch =
        f.category.toLowerCase() === category.toLowerCase() ||
        (category === 'WhatsApp' && lower.includes('whatsapp')) ||
        (category === 'Telegram' && lower.includes('telegram'));
      if (!catMatch) return false;
      seen.add(f.path);
      return true;
    });
  }, [category, scanResult]);

  if (!category) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${category} files`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg space-y-3 rounded-t-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">{category}</h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Top scanned files matching this category ({items.length})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close category sheet"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[var(--bg-subtle)] active:scale-[0.95]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {items.length === 0 ? (
          <p className="rounded-xl bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--ink-secondary)]">
            No individual large files cached for {category}.
          </p>
        ) : (
          <ul className="max-h-[55vh] space-y-1.5 overflow-auto">
            {items.map((item) => {
              const checked = selected.has(item.path);
              return (
                <li
                  key={item.path}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2"
                >
                  <button
                    type="button"
                    onClick={() => togglePath(item.path)}
                    aria-label={`Select ${item.name}`}
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg"
                  >
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-md border"
                      style={{
                        backgroundColor: checked ? 'var(--accent)' : 'var(--bg-surface)',
                        borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                        color: 'var(--accent-ink)',
                      }}
                    >
                      {checked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
                    </span>
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-[var(--ink-primary)]">
                      {item.name}
                    </p>
                    <p className="font-mono-tech truncate text-[10px] text-[var(--ink-muted)]">
                      {middleTruncate(item.path, 38)}
                    </p>
                  </div>
                  <span className="font-mono-tech tabular-nums shrink-0 text-[11px] font-semibold text-[var(--ink-secondary)]">
                    {formatBytes(item.sizeBytes)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    aria-label={`Preview ${item.name}`}
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--accent)] active:scale-[0.95]"
                  >
                    <Eye className="h-4 w-4" strokeWidth={2} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <FilePreviewSheet
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.name ?? ''}
        subtitle={previewItem?.path}
        filePath={previewItem?.path}
        sizeBytes={previewItem?.sizeBytes}
        mtimeMs={previewItem?.mtimeMs}
      />
    </div>
  );
}
