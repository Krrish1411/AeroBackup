import { ShieldCheck, ShieldX, Trash2 } from 'lucide-react';
import type { ArchiveManifest } from '../../bridge/types';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatBytes, formatRatio } from '../../lib/formatBytes';

interface ArchiveSummaryCardProps {
  manifest: ArchiveManifest;
  verifyState: 'idle' | 'verifying' | 'ok' | 'corrupt';
  confirmDelete: boolean;
  onVerify: () => void;
  onRequestDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}

export function ArchiveSummaryCard({
  manifest,
  verifyState,
  confirmDelete,
  onVerify,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: ArchiveSummaryCardProps) {
  return (
    <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{manifest.deviceModel}</p>
          <p className="font-mono-tech text-xs text-[var(--ink-muted)]">
            Tier {manifest.tierUsed} · {manifest.entryCount} entries ·{' '}
            {formatBytes(manifest.totalOriginalBytes)} → {formatBytes(manifest.totalStoredBytes)} (
            {formatRatio(manifest.totalOriginalBytes, manifest.totalStoredBytes)})
          </p>
        </div>
        {verifyState === 'ok' ? (
          <StatusBadge tone="success" label="Verified" />
        ) : verifyState === 'corrupt' ? (
          <StatusBadge
            tone="danger"
            icon={<ShieldX className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />}
            label="Corrupt"
          />
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2 text-[11px] text-[var(--ink-secondary)]">
        <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tech tabular-nums">
          Dedup saved: {formatBytes(manifest.dedupSavedBytes)}
        </span>
        <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tech tabular-nums">
          JXL saved: {formatBytes(manifest.jxlSavedBytes)}
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          disabled={verifyState === 'verifying'}
          onClick={onVerify}
          className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold active:scale-[0.98] disabled:opacity-50"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          <ShieldCheck className="h-4 w-4" strokeWidth={2} />
          <span>
            {verifyState === 'verifying'
              ? 'Verifying BLAKE3 Checksums…'
              : 'Verify Integrity (BLAKE3)'}
          </span>
        </button>
        {confirmDelete ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onConfirmDelete}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-xl px-4 text-xs font-semibold text-white active:scale-[0.98]"
              style={{ backgroundColor: 'var(--status-danger)' }}
            >
              Confirm Delete
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.98]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRequestDelete}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--status-danger)] active:scale-[0.98]"
          >
            <Trash2 className="h-4 w-4" strokeWidth={2} />
            <span>Delete Archive</span>
          </button>
        )}
      </div>
    </section>
  );
}
