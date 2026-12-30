import { useState } from 'react';
import { RefreshCw, RotateCcw, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import { restartApp } from '../../bridge/systemRestoreBridge';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { KpiNumber } from '../../components/ui/KpiNumber';
import { SlidingTabs } from '../../components/ui/SlidingTabs';
import { formatBytes } from '../../lib/formatBytes';
import { useCleanerStore } from '../../store/useCleanerStore';
import { AppsStorageTab, type AppsFilterMode } from './components/AppsStorageTab';
import { CategoryDrilldownSheet } from './components/CategoryDrilldownSheet';
import { DuplicateHunterTab } from './components/DuplicateHunterTab';
import { SmartJunkTab } from './components/SmartJunkTab';
import { CategoryBarChart, StorageDonutChart } from './components/StorageCharts';
import { VerifyPurgeSheet } from './components/VerifyPurgeSheet';

const CLEANER_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'apps', label: 'Apps' },
  { id: 'duplicates', label: 'Duplicates' },
  { id: 'junk', label: 'Junk' },
] as const;

type CleanerTabId = (typeof CLEANER_TABS)[number]['id'];

export default function CleanerHubView() {
  const [tab, setTab] = useState<CleanerTabId>('overview');
  const [appsFilter, setAppsFilter] = useState<AppsFilterMode>('all');
  const [drilldownCategory, setDrilldownCategory] = useState<string | null>(null);

  const scanResult = useCleanerStore((s) => s.scanResult);
  const selectedPaths = useCleanerStore((s) => s.selectedPathsForPurge);
  const purgeSheetOpen = useCleanerStore((s) => s.purgeSheetOpen);
  const isScanning = useCleanerStore((s) => s.isScanning);
  const scanProgress = useCleanerStore((s) => s.scanProgress);
  const runFullScan = useCleanerStore((s) => s.runFullScan);
  const cancelScan = useCleanerStore((s) => s.cancelScan);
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
      <section className="flex flex-col gap-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-semibold">Storage Analyzer &amp; Cleaner</h2>
            <HelpTipButton topic="app_cache_vs_data" compact />
          </div>
          <p className="font-mono-tech text-xs text-[var(--ink-muted)]">{lastScannedText}</p>
        </div>

        <button
          type="button"
          disabled={isScanning}
          onClick={() => void runFullScan()}
          className="inline-flex min-h-[48px] min-w-[160px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold active:scale-[0.97] disabled:opacity-60"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          <RefreshCw
            className={`h-4 w-4 ${isScanning ? 'animate-spin' : ''}`}
            strokeWidth={2}
          />
          <span>{isScanning ? 'Scanning…' : 'Scan Storage'}</span>
        </button>
      </section>

      {isScanning && scanProgress ? (
        <section className="space-y-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-medium text-[var(--ink-primary)]">
              {scanProgress.stage}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-mono-tech tabular-nums font-semibold text-[var(--accent)]">
                {scanProgress.percent}%
              </span>
              <button
                type="button"
                onClick={() => void cancelScan()}
                className="min-h-[44px] cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-3 text-xs font-semibold text-[var(--ink-secondary)] active:scale-[0.96]"
              >
                Cancel
              </button>
            </div>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full"
              style={{
                width: `${scanProgress.percent}%`,
                backgroundColor: 'var(--accent)',
                transition: 'width 260ms var(--ease-enter)',
              }}
            />
          </div>
        </section>
      ) : null}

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
              Fast offline scanner finds exact duplicate files, large files, old APKs, and WhatsApp/Telegram clutter.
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
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
              <p className="text-xs font-medium text-[var(--ink-muted)]">Used Storage</p>
              <p className="font-mono-tech tabular-nums mt-0.5 text-sm font-semibold">
                {formatBytes(scanResult.totalUsedBytes)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
              <p className="text-xs font-medium text-[var(--ink-muted)]">Free Space</p>
              <p className="font-mono-tech tabular-nums mt-0.5 text-sm font-semibold text-[var(--status-success)]">
                {formatBytes(scanResult.freeBytes)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
              <p className="text-xs font-medium text-[var(--ink-muted)]">OS / Total Tier</p>
              <p className="font-mono-tech tabular-nums mt-0.5 text-sm font-semibold">
                {formatBytes(scanResult.physicalTotalBytes)}
              </p>
              <p className="font-mono-tech tabular-nums text-xs text-[var(--ink-muted)]">
                {formatBytes(scanResult.systemPartitionBytes)} OS
              </p>
            </div>
          </div>

          {!scanResult.usageStatsGranted ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-[var(--status-warn)] p-3 text-xs sm:flex-row sm:items-center sm:justify-between" style={{ backgroundColor: 'var(--bg-warn-soft)' }}>
              <span className="inline-flex items-center gap-2 text-[var(--ink-primary)]">
                <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--status-warn)]" strokeWidth={2} />
                <span>Grant Usage Access to unlock exact per-app Data &amp; Cache sizes.</span>
              </span>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => void aeroBridge.openUsageAccessSettings()}
                  className="min-h-[44px] cursor-pointer rounded-xl px-4 text-xs font-semibold active:scale-[0.97]"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  Grant
                </button>
                <button
                  type="button"
                  onClick={() => void restartApp()}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold active:scale-[0.97]"
                >
                  <RotateCcw className="h-4 w-4" strokeWidth={2} />
                  <span>Restart</span>
                </button>
              </div>
            </div>
          ) : null}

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
                freeBytes={scanResult.freeBytes}
                categories={scanResult.categories}
              />
            </section>

            <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-xs font-semibold text-[var(--ink-secondary)]">
                Category Breakdown
              </p>
              <CategoryBarChart
                categories={scanResult.categories}
                onSelectCategory={(cat) => {
                  if (cat === 'Installed Apps') {
                    setAppsFilter('user');
                    setTab('apps');
                  } else if (cat === 'System Apps') {
                    setAppsFilter('system');
                    setTab('apps');
                  } else {
                    setDrilldownCategory(cat);
                  }
                }}
              />
            </section>
          </div>
        </div>
      ) : tab === 'apps' ? (
        <AppsStorageTab
          breakdown={scanResult.deviceBreakdown}
          filter={appsFilter}
          onFilterChange={setAppsFilter}
        />
      ) : tab === 'duplicates' ? (
        <DuplicateHunterTab />
      ) : (
        <SmartJunkTab scanResult={scanResult} />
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
            <span>Verify &amp; Purge Safely</span>
          </button>
        </div>
      ) : null}

      {purgeSheetOpen ? <VerifyPurgeSheet /> : null}
      {scanResult ? (
        <CategoryDrilldownSheet
          category={drilldownCategory}
          scanResult={scanResult}
          onClose={() => setDrilldownCategory(null)}
        />
      ) : null}
    </div>
  );
}
