import { useMemo, useState } from 'react';
import { Check, Eye, X } from 'lucide-react';
import { Drawer } from 'vaul';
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

  const categoryTotalBytes = useMemo(() => {
    if (!category) return 0;
    return (
      scanResult.categories.find((c) => c.category.toLowerCase() === category.toLowerCase())
        ?.bytes ?? 0
    );
  }, [category, scanResult.categories]);

  return (
    <>
      <Drawer.Root
        open={Boolean(category)}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]" />
          <Drawer.Content
            aria-label={category ? `${category} files` : 'Category files'}
            className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-h-[85vh] w-full max-w-lg flex-col gap-3 rounded-t-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 outline-none"
          >
            <div className="mx-auto h-1.5 w-10 shrink-0 rounded-full bg-[var(--border-strong)]" />
            <div className="flex items-center justify-between gap-2">
              <div>
                <Drawer.Title className="text-sm font-semibold">{category ?? ''}</Drawer.Title>
                <Drawer.Description className="text-[11px] text-[var(--ink-muted)]">
                  Top scanned files matching this category ({items.length})
                </Drawer.Description>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[var(--bg-subtle)] active:scale-[0.95]"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            {items.length === 0 ? (
              <p className="rounded-xl bg-[var(--bg-subtle)] p-6 text-center text-xs leading-relaxed text-[var(--ink-secondary)]">
                {categoryTotalBytes > 0
                  ? 'All files in this category are smaller than your top 50 largest files — use Full Backup to archive them or open your folder in Cleaner.'
                  : `No scanned files found for ${category}.`}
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
                        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg"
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
                        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--accent)] active:scale-[0.95]"
                      >
                        <Eye className="h-4 w-4" strokeWidth={2} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      <FilePreviewSheet
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.name ?? ''}
        subtitle={previewItem?.path}
        filePath={previewItem?.path}
        sizeBytes={previewItem?.sizeBytes}
        mtimeMs={previewItem?.mtimeMs}
      />
    </>
  );
}
