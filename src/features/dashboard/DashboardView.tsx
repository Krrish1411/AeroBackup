import { useEffect, useState } from 'react';
import { HardDriveUpload, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import type { ArchiveSummary } from '../../bridge/types';
import { KpiNumber } from '../../components/ui/KpiNumber';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAppStore } from '../../store/useAppStore';
import { ProtectionChecklistCard } from './ProtectionChecklistCard';
import { RecentArchivesCard } from './RecentArchivesCard';

const GB = 1024 * 1024 * 1024;

export default function DashboardView() {
  const tierStatus = useAppStore((s) => s.tierStatus);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openArchiveInRestore = useAppStore((s) => s.openArchiveInRestore);

  const [archives, setArchives] = useState<ArchiveSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const list = await aeroBridge.listLocalArchives();
        if (!active) return;
        setArchives(list);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const usedGb = tierStatus?.usedBytes ? tierStatus.usedBytes / GB : 0;
  const totalOrigBytes = archives.reduce(
    (acc, a) => acc + (Number(a.totalOriginalBytes) || 0),
    0
  );
  const totalStoredBytes = archives.reduce(
    (acc, a) => acc + (Number(a.totalStoredBytes) || 0),
    0
  );
  const backedUpGb = totalStoredBytes / GB;
  const savedPct =
    totalOrigBytes > 0
      ? Math.max(0, ((totalOrigBytes - totalStoredBytes) / totalOrigBytes) * 100)
      : 0;

  const isTier2 = tierStatus?.activeTier === 2;
  const allGranted = Boolean(tierStatus?.allFilesGranted);

  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
            <p className="text-xs font-medium text-[var(--ink-secondary)]">
              Device Storage Used
            </p>
            <KpiNumber value={usedGb} suffix="GB" />
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
            <p className="text-xs font-medium text-[var(--ink-secondary)]">
              Total Backed Up
            </p>
            <KpiNumber value={backedUpGb} suffix="GB" />
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
            <p className="text-xs font-medium text-[var(--ink-secondary)]">
              Space Saved (Lossless)
            </p>
            <KpiNumber value={savedPct} suffix="%" />
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold active:scale-[0.97]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <HardDriveUpload className="h-4 w-4" strokeWidth={2} />
            <span>New Backup</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cleaner')}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-sm font-semibold text-[var(--ink-primary)] active:scale-[0.97]"
          >
            <Sparkles className="h-4 w-4" strokeWidth={1.75} />
            <span>Analyze Storage</span>
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              tone={isTier2 ? 'success' : 'accent'}
              icon={
                isTier2 ? (
                  <Zap className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                )
              }
              label={isTier2 ? 'Tier 2 Shizuku Active' : 'Tier 1 Standard'}
            />
            {!allGranted ? <StatusBadge tone="warn" label="Storage Access Needed" /> : null}
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            {isTier2
              ? 'Full access enabled for SMS Threads, Android/data, OBB, and silent batch APK installs.'
              : 'Covers media, documents, Contacts, Call Logs, Calendar, and APKs offline. Add Shizuku for SMS Threads & Android/data.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="min-h-[44px] shrink-0 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.97]"
        >
          {isTier2 ? 'Diagnostics' : 'Manage Access'}
        </button>
      </section>

      <ProtectionChecklistCard />

      <RecentArchivesCard
        archives={archives}
        loading={loading}
        onInspect={openArchiveInRestore}
        onCreateFirst={() => setActiveTab('backup')}
      />
    </div>
  );
}
