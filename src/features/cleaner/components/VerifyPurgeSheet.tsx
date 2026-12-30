import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { aeroBridge } from '../../../bridge/aeroBridge';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { HelpTipButton } from '../../../components/ui/HelpTipButton';
import { HoldConfirmButton } from '../../../components/ui/HoldConfirmButton';
import { KpiNumber } from '../../../components/ui/KpiNumber';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { formatBytes, middleTruncate } from '../../../lib/formatBytes';
import { useCleanerStore } from '../../../store/useCleanerStore';
import { useSettingsStore } from '../../../store/useSettingsStore';

type PurgeStage =
  | 'review'
  | 'archiving'
  | 'verifying'
  | 'verified_ready'
  | 'purging'
  | 'done'
  | 'failed';

function makePurgeArchiveName(): string {
  const iso = new Date().toISOString();
  const date = iso.slice(0, 10);
  const hhmm = iso.slice(11, 16).replace(':', '');
  return `AeroPurge_${date}_${hhmm}.aerobackup`;
}

export function VerifyPurgeSheet() {
  const open = useCleanerStore((s) => s.purgeSheetOpen);
  const scanResult = useCleanerStore((s) => s.scanResult);
  const selected = useCleanerStore((s) => s.selectedPathsForPurge);
  const setOpen = useCleanerStore((s) => s.setPurgeSheetOpen);
  const getSelectedBytes = useCleanerStore((s) => s.getSelectedBytes);
  const clearSelection = useCleanerStore((s) => s.clearSelection);
  const runFullScan = useCleanerStore((s) => s.runFullScan);

  const defaultLevel = useSettingsStore((s) => s.defaultCompressionLevel);
  const defaultJxl = useSettingsStore((s) => s.defaultLosslessJxl);

  const [stage, setStage] = useState<PurgeStage>('review');
  const [archivePath, setArchivePath] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reclaimedBytes, setReclaimedBytes] = useState(0);
  const [purgedCount, setPurgedCount] = useState(0);

  const selectedList = useMemo(() => Array.from(selected), [selected]);
  const emptySet = useMemo(
    () => new Set(scanResult?.emptyFolders ?? []),
    [scanResult]
  );
  const filePaths = useMemo(
    () => selectedList.filter((p) => !emptySet.has(p)),
    [selectedList, emptySet]
  );
  const emptyFoldersOnly = selectedList.length > 0 && filePaths.length === 0;
  const selectedBytes = getSelectedBytes();
  const targetName = useMemo(() => makePurgeArchiveName(), []);
  const busy = stage === 'archiving' || stage === 'verifying' || stage === 'purging';

  const startArchiveAndVerify = async () => {
    if (selectedList.length === 0) return;
    setErrorMsg(null);
    if (emptyFoldersOnly) {
      setStage('verified_ready');
      return;
    }
    setStage('archiving');
    try {
      const summary = await aeroBridge.createArchiveFromPaths(
        filePaths,
        targetName,
        defaultLevel,
        defaultJxl
      );
      setArchivePath(summary.filePath);
      setStage('verifying');

      const verified = await aeroBridge.verifyArchive(summary.filePath);
      if (!verified) {
        setStage('failed');
        setErrorMsg(
          'Backup fingerprint check failed. Zero local files were deleted.'
        );
        return;
      }
      setStage('verified_ready');
    } catch (err) {
      setStage('failed');
      setErrorMsg(
        err instanceof Error
          ? `${err.message}. Zero local files were deleted.`
          : 'Verification failed. Zero local files were deleted.'
      );
    }
  };

  const handleConfirmPurge = async () => {
    if (stage !== 'verified_ready') return;
    setStage('purging');
    try {
      if (emptyFoldersOnly) {
        const res = await aeroBridge.deletePaths(selectedList);
        setPurgedCount(res.purgedCount);
        setReclaimedBytes(0);
        setStage('done');
        clearSelection();
        toast.success(`Removed ${res.purgedCount} empty folders.`);
        void runFullScan();
        return;
      }
      if (!archivePath) return;
      // Single-pass verify-purge: archive already passed full fingerprint verification above.
      const result = await aeroBridge.deleteVerifiedPaths(selectedList, archivePath);
      if (!result.archiveVerified) {
        setStage('failed');
        setErrorMsg('Verification state invalid. Zero local files were deleted.');
        return;
      }
      setPurgedCount(result.purgedCount);
      setReclaimedBytes(result.reclaimedBytes || selectedBytes);
      setStage('done');
      clearSelection();
      toast.success(
        `Freed ${formatBytes(result.reclaimedBytes || selectedBytes)} safely after verification.`
      );
      void runFullScan();
    } catch (err) {
      setStage('failed');
      setErrorMsg(err instanceof Error ? err.message : 'Purge interrupted.');
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!busy) setOpen(next);
      }}
      title="Verify & Free Space"
      description="Zero files are deleted until your backup archive passes a verified digital fingerprint check."
      footer={
        stage === 'review' ? (
          <button
            type="button"
            disabled={selectedList.length === 0}
            onClick={() => void startArchiveAndVerify()}
            className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold active:scale-[0.98] disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={2} />
            <span>Archive & Verify First (Recommended)</span>
          </button>
        ) : stage === 'verified_ready' ? (
          <HoldConfirmButton
            label={`Hold to Permanently Free ${formatBytes(selectedBytes)}`}
            holdingLabel="Keep holding to purge verified originals…"
            icon={<Trash2 className="h-4 w-4" strokeWidth={2} />}
            onConfirm={() => void handleConfirmPurge()}
          />
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => setOpen(false)}
            className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-sm font-medium active:scale-[0.98] disabled:opacity-50"
          >
            {busy ? 'Working…' : 'Close'}
          </button>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-end">
          <HelpTipButton topic="verify_purge" />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
            <p className="text-xs text-[var(--ink-muted)]">Selected Items</p>
            <p className="font-mono-tech tabular-nums mt-0.5 text-sm font-semibold">
              {selectedList.length}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
            <p className="text-xs text-[var(--ink-muted)]">Space to Reclaim</p>
            <p className="font-mono-tech tabular-nums mt-0.5 text-sm font-semibold">
              {formatBytes(selectedBytes)}
            </p>
          </div>
        </div>

        <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
          <StepRow
            label="1. Pack into lossless backup archive"
            done={
              stage === 'verifying' ||
              stage === 'verified_ready' ||
              stage === 'purging' ||
              stage === 'done'
            }
            active={stage === 'archiving'}
          />
          <StepRow
            label="2. Verify every file with a digital fingerprint"
            done={stage === 'verified_ready' || stage === 'purging' || stage === 'done'}
            active={stage === 'verifying'}
          />
          <StepRow
            label="3. Hold-to-Confirm remove local originals"
            done={stage === 'done'}
            active={stage === 'purging'}
          />
        </div>

        <p
          title={archivePath || targetName}
          className="font-mono-tech break-all text-xs text-[var(--ink-secondary)]"
        >
          {emptyFoldersOnly
            ? 'Empty folders only — no file data to archive.'
            : `Archive: ${middleTruncate(archivePath || `Internal/AeroBackup/${targetName}`, 46)}`}
        </p>

        {stage === 'verified_ready' ? (
          <StatusBadge
            tone="success"
            label={
              emptyFoldersOnly
                ? 'Empty Folders Ready to Remove'
                : 'Backup Verified — Safe to Free Space'
            }
          />
        ) : null}

        {stage === 'done' ? (
          <div className="space-y-1 rounded-xl border border-[var(--status-success)]/35 bg-[var(--status-success)]/10 p-4 text-center">
            <p className="text-xs font-medium text-[var(--status-success)]">
              Reclaimed from {purgedCount} verified {purgedCount === 1 ? 'file' : 'files'}
            </p>
            <KpiNumber value={reclaimedBytes / (1024 * 1024)} suffix="MB" />
          </div>
        ) : null}

        {stage === 'failed' && errorMsg ? (
          <div className="flex items-start gap-2 rounded-xl border border-[var(--status-danger)]/35 bg-[var(--status-danger)]/10 p-3 text-xs text-[var(--status-danger)]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
            <span>{errorMsg}</span>
          </div>
        ) : null}
      </div>
    </BottomSheet>
  );
}

function StepRow({
  label,
  done,
  active,
}: {
  label: string;
  done: boolean;
  active: boolean;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <CheckCircle2
        className={`h-4 w-4 shrink-0 ${
          done
            ? 'text-[var(--status-success)]'
            : active
              ? 'text-[var(--accent)] animate-pulse'
              : 'text-[var(--ink-muted)]'
        }`}
        strokeWidth={2}
      />
      <span
        className={
          done || active
            ? 'font-medium text-[var(--ink-primary)]'
            : 'text-[var(--ink-secondary)]'
        }
      >
        {label}
      </span>
    </div>
  );
}
