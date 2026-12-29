import { useState } from 'react';
import { RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { KpiNumber } from '../../components/ui/KpiNumber';
import { SlidingTabs } from '../../components/ui/SlidingTabs';
import { formatBytes } from '../../lib/formatBytes';
import { useCleanerStore } from '../../store/useCleanerStore';
import { CategoryBarChart, StorageDonutChart } from './components/StorageCharts';

const CLEANER_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'duplicates', label: 'Exact Duplicates' },
  { id: 'junk', label: 'Smart Junk' },
] as const;

type CleanerTabId = (typeof CLEANER_TABS)[number]['id'];

export default function CleanerHubView() {
  const [tab, setTab] = useState<CleanerTabId>('overview');

  const scanResult = useCleanerStore((s) => s.scanResult);
  const duplicateGroups = useCleanerStore((s) => s.duplicateGroups);
  const selectedPaths = useCleanerStore((s) => s.selectedPathsForPurge);
  const isScanning = useCleanerStore((s) => s.isScanning);
  const runFullScan = useCleanerStore((s) => s.runFullScan);
  const setPurgeSheetOpen = useCleanerStore((s) => s.setPurgeSheetOpen);
  const getSelectedBytes = useCleanerStore((s) => s.getSelectedBytes);

  const selectedBytes = getSelectedBytes();
  const reclaimableGb = (scanResult?.reclaimableBytes ?? 0) / (1024 * 1024 * 1024);

  const lastScannedText = scanResult
    ? `Scanned ${new Date(scanResult.scannedAtMs).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`
    : 'Not scanned yet';

  return (
    <div className="space-y-4">
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold">Storage Analyzer & Cleaner</h2>
          <p className="font-mono-tech text-xs text-[var(--ink-muted)]">
            {lastScannedText}
          </p>
        </div>

        <button
          type="button"
          disabled={isScanning}
          onClick={() => void runFullScan()}
          className="inline-flex min-h-[44px] min-w-[160px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold active:scale-[0.97] disabled:opacity-60"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          <RefreshCw
            className={`h-4 w-4 ${isScanning ? 'animate-spin' : ''}`}
            strokeWidth={2}
          />
          <span>{isScanning ? 'Scanning…' : 'Scan Storage'}</span>
        </button>
      </section>

      <SlidingTabs
        items={CLEANER_TABS}
        value={tab}
        onChange={setTab}
        ariaLabel="Storage cleaner sections"
      />

      {!scanResult ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center">
          <Sparkles className="h-6 w-6 text-[var(--ink-muted)]" strokeWidth={1.75} />
          <div className="space-y-1">
            <p className="text-sm font-semibold">Run your first storage scan</p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Rust parallel scanner finds exact duplicates, large files, old APKs, and WhatsApp/Telegram bloat offline.
            </p>
          </div>
          <button
            type="button"
            disabled={isScanning}
            onClick={() => void runFullScan()}
            className="min-h-[44px] cursor-pointer rounded-xl px-4 text-sm font-semibold active:scale-[0.97]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            {isScanning ? 'Scanning…' : 'Analyze Now'}
          </button>
        </section>
      ) : tab === 'overview' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--ink-secondary)]">
                Capacity Breakdown
              </p>
              <span className="text-xs font-medium text-[var(--status-success)]">
                Reclaimable: <KpiNumber value={reclaimableGb} suffix="GB" className="!text-sm" />
              </span>
            </div>
            <StorageDonutChart
              usedBytes={scanResult.totalUsedBytes}
              capacityBytes={scanResult.totalCapacityBytes}
              categories={scanResult.categories}
            />
          </section>

          <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">
              Category Breakdown
            </p>
            <CategoryBarChart categories={scanResult.categories} />
          </section>
        </div>
      ) : tab === 'duplicates' ? (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <p className="text-sm font-semibold">
            Exact Duplicates ({duplicateGroups.length} groups)
          </p>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Interactive duplicate hunter list & one-tap keep-one selection land in Phase 21.
          </p>
        </section>
      ) : (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <p className="text-sm font-semibold">Smart Junk & Large Files</p>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Largest files, old APKs, empty folders, and WhatsApp/Telegram tabs land in Phase 21.
          </p>
        </section>
      )}

      {selectedPaths.size > 0 ? (
        <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 md:bottom-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold">
              {selectedPaths.size} {selectedPaths.size === 1 ? 'item' : 'items'} selected
            </p>
            <p className="font-mono-tech tabular-nums text-xs text-[var(--ink-secondary)]">
              {formatBytes(selectedBytes)} reclaimable
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPurgeSheetOpen(true)}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold active:scale-[0.97]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={2} />
            <span>Verify & Purge Safely</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
