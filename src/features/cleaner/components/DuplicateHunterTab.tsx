import { useState } from 'react';
import { Check, CheckCheck, Copy, Eye } from 'lucide-react';
import { aeroBridge } from '../../../bridge/aeroBridge';
import { toWebViewFileUrl } from '../../../bridge/systemRestoreBridge';
import { FilePreviewSheet } from '../../../components/FilePreviewSheet';
import { KpiNumber } from '../../../components/ui/KpiNumber';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { formatBytes, middleTruncate } from '../../../lib/formatBytes';
import { useCleanerStore } from '../../../store/useCleanerStore';

const PAGE_SIZE = 100;
const IMG_EXT_REGEX = /\.(jpe?g|png|webp|heic|heif|gif)$/i;

export function DuplicateHunterTab() {
  const groups = useCleanerStore((s) => s.duplicateGroups);
  const selected = useCleanerStore((s) => s.selectedPathsForPurge);
  const togglePath = useCleanerStore((s) => s.togglePath);
  const selectAllKeepingOne = useCleanerStore((s) => s.selectAllDuplicatesKeepingOne);

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [preview, setPreview] = useState<{ path: string; sizeBytes: number } | null>(null);

  const totalReclaimable = groups.reduce((acc, g) => acc + g.reclaimableBytes, 0);
  const reclaimableMb = totalReclaimable / (1024 * 1024);
  const visibleGroups = groups.slice(0, visibleCount);
  const remaining = Math.max(0, groups.length - visibleGroups.length);
  const isNative = aeroBridge.isNativeAndroid();

  if (groups.length === 0) {
    return (
      <section className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center">
        <CheckCheck className="h-6 w-6 text-[var(--status-success)]" strokeWidth={1.75} />
        <p className="text-sm font-semibold">
          Zero exact duplicates found — your storage is clean
        </p>
        <p className="text-xs text-[var(--ink-secondary)]">
          Verified via 3-step size, preview, and full digital fingerprint comparison.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-3">
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[var(--ink-secondary)]">
            Reclaimable from {groups.length} duplicate groups
          </p>
          <KpiNumber value={reclaimableMb} suffix="MB" />
        </div>
        <button
          type="button"
          onClick={selectAllKeepingOne}
          className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold active:scale-[0.97]"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          <Copy className="h-4 w-4" strokeWidth={2} />
          <span>Keep 1 Copy, Select All Duplicates</span>
        </button>
      </section>

      <div className="space-y-3">
        {visibleGroups.map((group) => {
          const firstPath = group.paths[0] ?? '';
          const showThumb = isNative && IMG_EXT_REGEX.test(firstPath);
          return (
            <section
              key={group.hashHex}
              className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {showThumb ? (
                    <img
                      src={toWebViewFileUrl(firstPath)}
                      alt=""
                      className="h-10 w-10 shrink-0 rounded-lg bg-[var(--bg-subtle)] object-cover"
                    />
                  ) : null}
                  <div className="space-y-0.5">
                    <StatusBadge
                      tone="accent"
                      label={`Exact match · ${group.hashHex.slice(0, 8)}`}
                      className="font-mono-tech"
                    />
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {group.paths.length} copies · {formatBytes(group.sizeBytes)} each
                    </p>
                  </div>
                </div>
                <span className="font-mono-tech tabular-nums text-xs font-semibold text-[var(--status-warn)]">
                  Save {formatBytes(group.reclaimableBytes)}
                </span>
              </div>

              <ul className="space-y-1.5">
                {group.paths.map((filePath, idx) => {
                  const checked = selected.has(filePath);
                  return (
                    <li
                      key={filePath}
                      className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => togglePath(filePath)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                      >
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                          style={{
                            backgroundColor: checked ? 'var(--accent)' : 'var(--bg-surface)',
                            borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                            color: 'var(--accent-ink)',
                          }}
                        >
                          {checked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            title={filePath}
                            className="font-mono-tech break-all text-xs text-[var(--ink-primary)] sm:truncate sm:break-normal"
                          >
                            {middleTruncate(filePath, 40)}
                          </p>
                          {idx === 0 ? (
                            <p className="text-xs font-medium text-[var(--status-success)]">
                              Keep Copy #1
                            </p>
                          ) : null}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreview({ path: filePath, sizeBytes: group.sizeBytes })}
                        aria-label={`Preview ${filePath}`}
                        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--accent)] active:scale-[0.95]"
                      >
                        <Eye className="h-4 w-4" strokeWidth={2} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {remaining > 0 ? (
        <button
          type="button"
          onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
          className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold active:scale-[0.98]"
        >
          Load {Math.min(PAGE_SIZE, remaining)} More Groups ({remaining} remaining)
        </button>
      ) : null}

      <FilePreviewSheet
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.path.split('/').pop() ?? ''}
        subtitle={preview?.path}
        filePath={preview?.path}
        sizeBytes={preview?.sizeBytes}
      />
    </div>
  );
}
