import { useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BackupCategoryId } from '../../bridge/types';
import { estimateBackupBytes, isSpaceWarning } from '../../lib/backupEstimate';
import { formatBytes } from '../../lib/formatBytes';
import { useAppStore } from '../../store/useAppStore';
import { useCleanerStore } from '../../store/useCleanerStore';

export function BackupSizeEstimate({ selected }: { selected: BackupCategoryId[] }) {
  const scanResult = useCleanerStore((s) => s.scanResult);
  const tierStatus = useAppStore((s) => s.tierStatus);

  const estimatedBytes = useMemo(() => {
    if (!scanResult || selected.length === 0) return null;
    return estimateBackupBytes(selected, scanResult.categories);
  }, [scanResult, selected]);

  const deviceFreeBytes =
    tierStatus?.freeBytes ??
    scanResult?.freeBytes ??
    (tierStatus &&
    typeof tierStatus.totalCapacityBytes === 'number' &&
    typeof tierStatus.usedBytes === 'number'
      ? Math.max(0, tierStatus.totalCapacityBytes - tierStatus.usedBytes)
      : null);

  if (estimatedBytes === null || estimatedBytes <= 0) return null;

  const isLowFreeSpace = isSpaceWarning(estimatedBytes, deviceFreeBytes);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs">
        <span className="text-[var(--ink-secondary)]">
          Estimated backup size{' '}
          <span className="text-[11px] text-[var(--ink-muted)]">(based on last scan)</span>
        </span>
        <span className="font-mono-tech tabular-nums font-semibold text-[var(--ink-primary)]">
          ~{formatBytes(estimatedBytes)}
        </span>
      </div>

      {isLowFreeSpace && deviceFreeBytes !== null ? (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-xs text-[var(--status-danger)]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          <span>
            Estimated size (~{formatBytes(estimatedBytes)}) exceeds 90% of available free space (
            {formatBytes(deviceFreeBytes)}). Deselect large categories or stream directly via PC USB Link.
          </span>
        </div>
      ) : null}
    </div>
  );
}
