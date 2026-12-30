import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  HardDriveUpload,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import type { ArchiveSummary } from '../../bridge/types';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { KpiNumber } from '../../components/ui/KpiNumber';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAppStore } from '../../store/useAppStore';
import { ProtectionChecklistCard } from './ProtectionChecklistCard';
import { RecentArchivesCard } from './RecentArchivesCard';

const GB = 1024 * 1024 * 1024;

export default function DashboardView() {
  const tierStatus = useAppStore((s) => s.tierStatus);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openFactoryResetWizard = useAppStore((s) => s.openFactoryResetWizard);
  const openPcTransfer = useAppStore((s) => s.openPcTransfer);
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

  const isAdvanced = tierStatus?.activeTier === 2;
  const allGranted = Boolean(tierStatus?.allFilesGranted);
  const latestArchive = archives[0] ?? null;

  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1.5">
            {!allGranted ? (
              <StatusBadge tone="warn" label="Storage Access Needed" />
            ) : archives.length === 0 ? (
              <StatusBadge tone="accent" label="Not Backed Up Yet" />
            ) : (
              <StatusBadge tone="success" label="Phone Backed Up" />
            )}
            <h2 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
              {!allGranted
                ? 'Allow access to start protecting your phone'
                : archives.length === 0
                  ? 'Create your first offline backup'
                  : 'Your phone has a local backup vault'}
            </h2>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              {!allGranted
                ? 'Grant Storage Access in Settings so AeroBackup can protect your photos, files, and WhatsApp media.'
                : latestArchive
                  ? `Latest backup saved ${new Date(latestArchive.createdUnixMs).toLocaleDateString()} (${backedUpGb.toFixed(1)} GB stored locally).`
                  : 'Save your photos, WhatsApp, contacts, and apps before formatting or switching phones.'}
            </p>
          </div>
          <HelpTipButton topic="offline_vault" compact />
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold active:scale-[0.97]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <HardDriveUpload className="h-4 w-4" strokeWidth={2} />
            <span>Back Up My Phone</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cleaner')}
            className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-4 text-sm font-semibold text-[var(--ink-primary)] active:scale-[0.97]"
          >
            <Sparkles className="h-4 w-4" strokeWidth={1.75} />
            <span>Clean Storage</span>
          </button>
        </div>
      </section>

      <section
        className="flex flex-col gap-3 rounded-3xl border border-[var(--status-warn)]/35 p-4 sm:flex-row sm:items-center sm:justify-between"
        style={{ backgroundColor: 'var(--bg-warn-soft)' }}
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-warn)]"
            strokeWidth={2}
          />
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[var(--ink-primary)]">
              Planning to Format Your Phone?
            </p>
            <p className="text-xs leading-relaxed text-[var(--ink-primary)]">
              Formatting wipes internal storage. Always copy your backup file to a PC or USB
              drive before resetting.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <HelpTipButton topic="off_phone_copy" compact />
          <button
            type="button"
            onClick={openFactoryResetWizard}
            className="min-h-[48px] cursor-pointer rounded-xl px-4 text-xs font-semibold active:scale-[0.97]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            Format Phone Safely
          </button>
          <button
            type="button"
            onClick={openPcTransfer}
            className="min-h-[44px] cursor-pointer rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.97]"
          >
            Copy to PC
          </button>
        </div>
      </section>

      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
          <p className="text-xs font-medium text-[var(--ink-secondary)]">Phone Used</p>
          <KpiNumber value={usedGb} suffix="GB" />
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
          <p className="text-xs font-medium text-[var(--ink-secondary)]">Backed Up</p>
          <KpiNumber value={backedUpGb} suffix="GB" />
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
          <p className="text-xs font-medium text-[var(--ink-secondary)]">Space Saved</p>
          <KpiNumber value={savedPct} suffix="%" />
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              tone={isAdvanced ? 'success' : 'accent'}
              icon={
                isAdvanced ? (
                  <Zap className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                )
              }
              label={isAdvanced ? 'Advanced Mode (Shizuku)' : 'Standard Protection'}
            />
            <HelpTipButton topic="access_mode" compact />
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            {isAdvanced
              ? 'Full access enabled for SMS threads, app data folders, and silent app installs.'
              : 'Covers photos, videos, WhatsApp media, contacts, call logs, calendar, and apps.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="min-h-[44px] shrink-0 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-4 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.97]"
        >
          Manage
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
