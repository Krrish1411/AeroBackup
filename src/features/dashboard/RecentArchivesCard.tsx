import { Archive, ArrowRight, FolderOpen } from 'lucide-react';
import type { ArchiveSummary } from '../../bridge/types';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatBytes, formatRatio, middleTruncate } from '../../lib/formatBytes';

interface RecentArchivesCardProps {
  archives: ArchiveSummary[];
  loading: boolean;
  onInspect: (archivePath: string) => void;
  onCreateFirst: () => void;
}

function formatDate(unixMs: number): string {
  if (!Number.isFinite(unixMs) || unixMs <= 0) return 'Unknown date';
  return new Date(unixMs).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function RecentArchivesCard({
  archives,
  loading,
  onInspect,
  onCreateFirst,
}: RecentArchivesCardProps) {
  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Archive className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.75} />
          <h2 className="text-sm font-semibold">Recent Archives</h2>
        </div>
        <span className="font-mono-tech text-xs text-[var(--ink-muted)]">
          Internal/AeroBackup
        </span>
      </div>

      {loading ? (
        <div className="space-y-2" role="status" aria-label="Loading archives">
          <div className="h-16 w-full animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
          <div className="h-16 w-full animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
        </div>
      ) : archives.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-6 text-center">
          <FolderOpen className="h-6 w-6 text-[var(--ink-muted)]" strokeWidth={1.75} />
          <div className="space-y-1">
            <p className="text-sm font-medium text-[var(--ink-primary)]">
              No archives yet
            </p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Create your first lossless .aerobackup snapshot to keep data safe offline.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateFirst}
            className="min-h-[44px] cursor-pointer rounded-xl px-4 text-sm font-semibold active:scale-[0.97]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            Create First Backup
          </button>
        </div>
      ) : (
        <ul className="space-y-2">
          {archives.map((item) => {
            const ratio = formatRatio(item.totalOriginalBytes, item.totalStoredBytes);
            return (
              <li
                key={item.archiveId || item.filePath}
                className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <p
                    title={item.fileName}
                    className="font-mono-tech break-all text-xs font-medium text-[var(--ink-primary)] sm:truncate sm:break-normal"
                  >
                    {middleTruncate(item.fileName, 34)}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
                    <span>{formatDate(item.createdUnixMs)}</span>
                    <span className="font-mono-tech tabular-nums">
                      {item.totalOriginalBytes > 0
                        ? `${formatBytes(item.totalOriginalBytes)} → ${formatBytes(item.totalStoredBytes)}`
                        : formatBytes(item.totalStoredBytes)}
                    </span>
                    {item.totalOriginalBytes > 0 ? (
                      <StatusBadge
                        tone={item.verified ? 'success' : 'neutral'}
                        label={ratio}
                        className="font-mono-tech tabular-nums"
                      />
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onInspect(item.filePath)}
                  className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.97]"
                >
                  <span>Inspect / Restore</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
