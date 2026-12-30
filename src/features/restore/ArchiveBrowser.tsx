import { useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import * as Switch from '@radix-ui/react-switch';
import { Check, Eye, FolderDown, Search } from 'lucide-react';
import {
  cleanupPreviewCache,
  extractPreviewFile,
  type PreviewFileResult,
} from '../../bridge/systemRestoreBridge';
import type { ManifestEntry } from '../../bridge/types';
import { FilePreviewSheet } from '../../components/FilePreviewSheet';
import { formatBytes, middleTruncate } from '../../lib/formatBytes';

interface ArchiveBrowserProps {
  archivePath: string;
  entries: ManifestEntry[];
  isTier2: boolean;
  restoring: boolean;
  onRestoreSelected: (paths: string[], silentApkInstall: boolean) => void;
  onRestoreAll: (silentApkInstall: boolean) => void;
}

const PAGE_SIZE = 100;

export function ArchiveBrowser({
  archivePath,
  entries,
  isTier2,
  restoring,
  onRestoreSelected,
  onRestoreAll,
}: ArchiveBrowserProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [silentInstall, setSilentInstall] = useState(false);
  const [previewEntry, setPreviewEntry] = useState<ManifestEntry | null>(null);
  const [previewData, setPreviewData] = useState<PreviewFileResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const openPreview = async (entry: ManifestEntry) => {
    setPreviewEntry(entry);
    setPreviewData(null);
    setPreviewError(null);
    setPreviewLoading(true);
    try {
      const res = await extractPreviewFile(archivePath, entry.archivePath);
      setPreviewData(res);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setPreviewLoading(false);
    }
  };

  const closePreview = () => {
    setPreviewEntry(null);
    setPreviewData(null);
    setPreviewError(null);
    void cleanupPreviewCache();
  };

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries) {
      counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [entries]);

  const hasApks = useMemo(
    () => entries.some((e) => e.category === 'apks' || e.archivePath.endsWith('.apk')),
    [entries]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.archivePath.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q)
      );
    });
  }, [entries, category, query]);

  const visibleEntries = filtered.slice(0, visibleCount);
  const remaining = Math.max(0, filtered.length - visibleEntries.length);
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((entry) => selected.has(entry.archivePath));

  const toggleSelectFiltered = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const entry of filtered) next.delete(entry.archivePath);
      } else {
        for (const entry of filtered) next.add(entry.archivePath);
      }
      return next;
    });
  };

  const togglePath = (path: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') {
      setQuery('');
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
          strokeWidth={1.75}
        />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
          onKeyDown={handleSearchKeyDown}
          onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' })}
          placeholder="Search files inside archive…"
          aria-label="Search files inside archive"
          className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] pl-9 pr-3 text-sm text-[var(--ink-primary)] outline-none"
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            setCategory('all');
            setVisibleCount(PAGE_SIZE);
          }}
          className="min-h-[44px] cursor-pointer rounded-full border px-3.5 text-xs font-medium active:scale-[0.97]"
          style={{
            backgroundColor: category === 'all' ? 'var(--accent)' : 'var(--bg-tonal)',
            borderColor: category === 'all' ? 'var(--accent)' : 'var(--border-subtle)',
            color: category === 'all' ? 'var(--accent-ink)' : 'var(--ink-secondary)',
          }}
        >
          All ({entries.length})
        </button>
        {categories.map(([cat, count]) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                setVisibleCount(PAGE_SIZE);
              }}
              className="min-h-[44px] cursor-pointer rounded-full border px-3.5 text-xs font-medium capitalize active:scale-[0.97]"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--bg-tonal)',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              {cat} ({count})
            </button>
          );
        })}
        {filtered.length > 0 ? (
          <button
            type="button"
            onClick={toggleSelectFiltered}
            className="min-h-[44px] cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--accent)] active:scale-[0.97]"
          >
            {allFilteredSelected ? 'Clear Selection' : 'Select All Filtered'}
          </button>
        ) : null}
      </div>

      {hasApks && isTier2 ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold">Silent Batch Install APKs</p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Uses Advanced Mode (Shizuku) to install restored apps automatically.
            </p>
          </div>
          <Switch.Root
            checked={silentInstall}
            onCheckedChange={setSilentInstall}
            aria-label="Enable silent batch APK install via Shizuku"
            className="relative h-7 w-12 shrink-0 cursor-pointer rounded-full border border-[var(--border-strong)] transition-colors"
            style={{ backgroundColor: silentInstall ? 'var(--accent)' : 'var(--bg-surface)' }}
          >
            <Switch.Thumb
              className="block h-5 w-5 rounded-full bg-white shadow transition-transform"
              style={{ transform: silentInstall ? 'translateX(22px)' : 'translateX(2px)' }}
            />
          </Switch.Root>
        </div>
      ) : null}

      {visibleEntries.length === 0 ? (
        <p className="rounded-xl bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--ink-secondary)]">
          No entries match your filter.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {visibleEntries.map((entry) => {
            const isChecked = selected.has(entry.archivePath);
            return (
              <li
                key={entry.archivePath}
                className="flex min-h-[48px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2"
              >
                <button
                  type="button"
                  onClick={() => togglePath(entry.archivePath)}
                  aria-label={`Select ${entry.archivePath}`}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center"
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-md border"
                    style={{
                      backgroundColor: isChecked ? 'var(--accent)' : 'var(--bg-surface)',
                      borderColor: isChecked ? 'var(--accent)' : 'var(--border-strong)',
                      color: 'var(--accent-ink)',
                    }}
                  >
                    {isChecked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void openPreview(entry)}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                >
                  <p
                    title={entry.archivePath}
                    className="font-mono-tech break-all text-xs font-medium text-[var(--ink-primary)] sm:truncate sm:break-normal"
                  >
                    {middleTruncate(entry.archivePath, 38)}
                  </p>
                  <p className="font-mono-tech tabular-nums text-xs text-[var(--ink-muted)]">
                    {entry.category} · {formatBytes(entry.originalSize)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => void openPreview(entry)}
                  aria-label={`Preview ${entry.archivePath}`}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--accent)] active:scale-[0.95]"
                >
                  <Eye className="h-4 w-4" strokeWidth={2} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {remaining > 0 ? (
        <button
          type="button"
          onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
          className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.98]"
        >
          Load {Math.min(PAGE_SIZE, remaining)} More ({remaining} remaining)
        </button>
      ) : null}

      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 md:bottom-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={restoring || selected.size === 0}
            onClick={() => onRestoreSelected(Array.from(selected), silentInstall)}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <FolderDown className="h-4 w-4" strokeWidth={2} />
            <span>Restore Selected ({selected.size})</span>
          </button>
          <button
            type="button"
            disabled={restoring || entries.length === 0}
            onClick={() => onRestoreAll(silentInstall)}
            className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Restore All ({entries.length})
          </button>
        </div>
        <p className="text-center text-xs text-[var(--ink-muted)]">
          Tap any filename or eye icon to preview before restoring.
        </p>
      </div>

      <FilePreviewSheet
        open={Boolean(previewEntry)}
        onClose={closePreview}
        title={previewEntry?.archivePath.split('/').pop() ?? ''}
        subtitle={previewEntry?.archivePath}
        filePath={previewData?.filePath}
        sizeBytes={previewData?.sizeBytes ?? previewEntry?.originalSize}
        mtimeMs={previewEntry?.mtimeMs}
        mimeHint={previewData?.ext}
        textContent={previewData?.textContent}
        loading={previewLoading}
        error={previewError}
      />
    </section>
  );
}
