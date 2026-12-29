import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatBytes, formatRatio, middleTruncate } from '../../lib/formatBytes';
import { useAppStore } from '../../store/useAppStore';
import { useBackupStore } from '../../store/useBackupStore';

const STAGE_LABELS: Record<string, string> = {
  preparing: 'Staging Tier 1',
  collecting: 'Collecting Data',
  packing: 'Dedup & Compressing',
  verifying: 'Verifying Footer',
  complete: 'Done',
  cancelled: 'Cancelled',
  error: 'Error',
};

export function BackupProgressSheet() {
  const sheetOpen = useBackupStore((s) => s.sheetOpen);
  const isRunning = useBackupStore((s) => s.isRunning);
  const progress = useBackupStore((s) => s.jobProgress);
  const lastArchive = useBackupStore((s) => s.lastArchive);
  const errorMessage = useBackupStore((s) => s.errorMessage);
  const setSheetOpen = useBackupStore((s) => s.setSheetOpen);
  const cancelActiveBackup = useBackupStore((s) => s.cancelActiveBackup);
  const openArchiveInRestore = useAppStore((s) => s.openArchiveInRestore);

  const stage = progress?.stage ?? 'preparing';
  const percent = Math.max(0, Math.min(100, progress?.percent ?? 0));
  const speedMb =
    progress && progress.speedBytesPerSec > 0
      ? `${(progress.speedBytesPerSec / (1024 * 1024)).toFixed(0)} MB/s`
      : '—';

  const ratio =
    lastArchive
      ? formatRatio(lastArchive.totalOriginalBytes, lastArchive.totalStoredBytes)
      : progress && progress.processedBytes > 0
        ? formatRatio(progress.processedBytes, progress.storedBytes)
        : '0.0%';

  return (
    <BottomSheet
      open={sheetOpen}
      onOpenChange={(next) => {
        if (!isRunning) setSheetOpen(next);
      }}
      title={STAGE_LABELS[stage] ?? 'Backup Progress'}
      description={
        isRunning
          ? 'Keep AeroBackup open or lock your screen — ForegroundService protects this job.'
          : lastArchive
            ? 'Archive written atomically with BLAKE3 integrity verification.'
            : 'Backup job finished.'
      }
      footer={
        isRunning ? (
          <button
            type="button"
            onClick={() => void cancelActiveBackup()}
            className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[var(--status-danger)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--status-danger)] active:scale-[0.98]"
          >
            Cancel Backup
          </button>
        ) : lastArchive ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-sm font-medium text-[var(--ink-primary)] active:scale-[0.98]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                openArchiveInRestore(lastArchive.filePath);
              }}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={2} />
              <span>Verify Now</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSheetOpen(false)}
            className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-sm font-medium active:scale-[0.98]"
          >
            Dismiss
          </button>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge
            tone={
              stage === 'complete'
                ? 'success'
                : stage === 'error'
                  ? 'danger'
                  : stage === 'cancelled'
                    ? 'warn'
                    : 'accent'
            }
            icon={
              stage === 'complete' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              ) : stage === 'error' ? (
                <XCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              ) : undefined
            }
            label={STAGE_LABELS[stage] ?? stage}
          />
          <span className="font-mono-tech tabular-nums text-xs text-[var(--ink-secondary)]">
            {percent}% · {speedMb}
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full origin-left rounded-full"
            style={{
              backgroundColor:
                stage === 'complete'
                  ? 'var(--status-success)'
                  : stage === 'error'
                    ? 'var(--status-danger)'
                    : 'var(--accent)',
              transform: `scaleX(${percent / 100})`,
              transition: 'transform 180ms var(--ease-enter)',
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <p className="text-[11px] text-[var(--ink-muted)]">Original → Stored</p>
            <p className="font-mono-tech tabular-nums mt-0.5 text-xs font-medium">
              {formatBytes(
                lastArchive?.totalOriginalBytes ?? progress?.processedBytes ?? 0
              )}{' '}
              →{' '}
              {formatBytes(
                lastArchive?.totalStoredBytes ?? progress?.storedBytes ?? 0
              )}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <p className="text-[11px] text-[var(--ink-muted)]">Compression Delta</p>
            <p className="font-mono-tech tabular-nums mt-0.5 text-xs font-semibold text-[var(--status-success)]">
              {ratio}
            </p>
          </div>
        </div>

        <p
          title={progress?.currentItem ?? ''}
          className="font-mono-tech break-all text-xs text-[var(--ink-secondary)]"
        >
          {middleTruncate(progress?.currentItem ?? 'Preparing…', 46)}
        </p>

        {errorMessage ? (
          <p className="rounded-xl border border-[var(--status-danger)]/35 bg-[var(--status-danger)]/10 p-3 text-xs text-[var(--status-danger)]">
            {errorMessage}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
