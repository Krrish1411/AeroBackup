import { useEffect, useState } from 'react';
import * as Switch from '@radix-ui/react-switch';
import { toast } from 'sonner';
import { Check, ExternalLink, RefreshCw, ShieldCheck, Zap } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import type { EngineInfo } from '../../bridge/types';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { SlidingTabs } from '../../components/ui/SlidingTabs';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { UpdateNoticeModal } from '../../components/UpdateNoticeModal';
import {
  fetchRemoteVersion,
  hasNewerVersion,
  type RemoteVersionInfo,
} from '../../lib/updateChecker';
import { APP_NAME, APP_VERSION, GITHUB_REPO } from '../../lib/version';
import { useAppStore } from '../../store/useAppStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useThemeStore, type AccentPreset, type ThemeMode } from '../../store/useThemeStore';
import { PermissionsCard } from './PermissionsCard';
import { TransferHubCard } from './TransferHubCard';

const MODE_TABS = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
] as const;

const PROFILE_TABS = [
  { id: '1', label: 'Fast L1' },
  { id: '6', label: 'Balanced L6' },
  { id: '12', label: 'Max L12' },
] as const;

const ACCENTS: {
  id: AccentPreset;
  label: string;
  lightHex: string;
  darkHex: string;
}[] = [
  { id: 'teal', label: 'Industrial Teal', lightHex: '#0F766E', darkHex: '#2DD4BF' },
  { id: 'cobalt', label: 'Signal Cobalt', lightHex: '#1D4ED8', darkHex: '#60A5FA' },
  { id: 'emerald', label: 'Vault Emerald', lightHex: '#047857', darkHex: '#34D399' },
  { id: 'amber', label: 'Forge Amber', lightHex: '#B45309', darkHex: '#FBBF24' },
  { id: 'slate', label: 'Monochrome Steel', lightHex: '#334155', darkHex: '#CBD5E1' },
];

export default function SettingsView() {
  const mode = useThemeStore((s) => s.mode);
  const accent = useThemeStore((s) => s.accent);
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const setMode = useThemeStore((s) => s.setMode);
  const setAccent = useThemeStore((s) => s.setAccent);

  const tierStatus = useAppStore((s) => s.tierStatus);
  const refreshTierStatus = useAppStore((s) => s.refreshTierStatus);

  const defaultLevel = useSettingsStore((s) => s.defaultCompressionLevel);
  const defaultJxl = useSettingsStore((s) => s.defaultLosslessJxl);
  const checkUpdates = useSettingsStore((s) => s.checkUpdatesOnLaunch);
  const setDefaultLevel = useSettingsStore((s) => s.setDefaultCompressionLevel);
  const setDefaultJxl = useSettingsStore((s) => s.setDefaultLosslessJxl);
  const setCheckUpdates = useSettingsStore((s) => s.setCheckUpdatesOnLaunch);

  const [busy, setBusy] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [remoteUpdate, setRemoteUpdate] = useState<RemoteVersionInfo | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [engineInfo, setEngineInfo] = useState<EngineInfo | null>(null);

  useEffect(() => {
    let mounted = true;
    void aeroBridge.getEngineInfo().then((info) => {
      if (mounted) setEngineInfo(info);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    try {
      const remote = await fetchRemoteVersion();
      if (!remote) {
        toast('Unable to reach GitHub Pages right now.');
        return;
      }
      if (hasNewerVersion(remote)) {
        setRemoteUpdate(remote);
        setUpdateModalOpen(true);
      } else {
        toast.success(`You're on the latest version (v${APP_VERSION}).`);
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleGrantShizuku = async () => {
    setBusy(true);
    try {
      await aeroBridge.requestShizukuPermission();
      await refreshTierStatus();
      toast.success('Refreshed Shizuku tier status.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Shizuku request failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div>
          <h2 className="text-base font-semibold">Appearance &amp; Theme</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Theme mode and high-contrast accent colors save automatically.
          </p>
        </div>

        <SlidingTabs
          items={MODE_TABS}
          value={mode}
          onChange={(next) => setMode(next as ThemeMode)}
          ariaLabel="Theme mode"
          triggerKey={accent}
        />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ACCENTS.map((item) => {
            const active = item.id === accent;
            const swatchColor = resolvedTheme === 'dark' ? item.darkHex : item.lightHex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAccent(item.id)}
                className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 text-xs font-medium active:scale-[0.98]"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  borderColor: active ? swatchColor : 'var(--border-subtle)',
                  color: 'var(--ink-primary)',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full"
                    style={{ backgroundColor: swatchColor }}
                  />
                  <span>{item.label}</span>
                </span>
                {active ? (
                  <Check className="h-4 w-4 shrink-0" style={{ color: swatchColor }} strokeWidth={2.5} />
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-semibold">Backup Defaults</h2>
            <HelpTipButton topic="lossless_compression" compact />
          </div>
          <StatusBadge
            tone="accent"
            label={
              engineInfo
                ? `Engine v${engineInfo.version} · ${engineInfo.jxlAvailable ? 'Photo Saver Ready' : 'Standard'} · ${engineInfo.encryption}`
                : 'Loading engine info…'
            }
          />
        </div>

        <SlidingTabs
          items={PROFILE_TABS}
          value={String(defaultLevel) as '1' | '6' | '12'}
          onChange={(val) => setDefaultLevel(Number(val) as 1 | 6 | 12)}
          ariaLabel="Default compression profile"
        />

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold">Lossless Photo Packing Default</p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Automatically verified — falls back to original file if needed.
            </p>
          </div>
          <Switch.Root
            checked={defaultJxl}
            onCheckedChange={setDefaultJxl}
            aria-label="Default lossless JPEG XL setting"
            className="relative h-7 w-12 shrink-0 cursor-pointer rounded-full border border-[var(--border-strong)] transition-colors"
            style={{ backgroundColor: defaultJxl ? 'var(--accent)' : 'var(--bg-surface)' }}
          >
            <Switch.Thumb
              className="block h-5 w-5 rounded-full bg-white shadow transition-transform"
              style={{ transform: defaultJxl ? 'translateX(22px)' : 'translateX(2px)' }}
            />
          </Switch.Root>
        </div>
      </section>

      <PermissionsCard />

      <section className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
            <h2 className="text-sm font-semibold">Advanced Mode (Shizuku)</h2>
            <HelpTipButton topic="access_mode" compact />
          </div>
          <StatusBadge
            tone={tierStatus?.shizukuGranted ? 'success' : tierStatus?.shizukuInstalled ? 'warn' : 'neutral'}
            label={
              tierStatus?.shizukuGranted
                ? 'Active'
                : tierStatus?.shizukuInstalled
                  ? 'Installed · Not Granted'
                  : 'Not Installed'
            }
          />
        </div>

        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
          Optional for SMS threads, app data folders, and silent app installs: install Shizuku → enable Wireless Debugging in Developer Options → pair &amp; start Shizuku → tap below.
        </p>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGrantShizuku()}
          className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold active:scale-[0.98] disabled:opacity-50"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          <Zap className="h-4 w-4" strokeWidth={2} />
          <span>{tierStatus?.shizukuGranted ? 'Refresh Shizuku Status' : 'Grant Shizuku Permission'}</span>
        </button>
      </section>

      <TransferHubCard />

      <section className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold">App &amp; Updates</p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Check GitHub Pages for updates &amp; notices. Turn off for 100% zero network requests.
            </p>
          </div>
          <Switch.Root
            checked={checkUpdates}
            onCheckedChange={setCheckUpdates}
            aria-label="Toggle automatic update checks"
            className="relative h-7 w-12 shrink-0 cursor-pointer rounded-full border border-[var(--border-strong)] transition-colors"
            style={{ backgroundColor: checkUpdates ? 'var(--accent)' : 'var(--bg-surface)' }}
          >
            <Switch.Thumb
              className="block h-5 w-5 rounded-full bg-white shadow transition-transform"
              style={{ transform: checkUpdates ? 'translateX(22px)' : 'translateX(2px)' }}
            />
          </Switch.Root>
        </div>

        <button
          type="button"
          disabled={checkingUpdate}
          onClick={() => void handleCheckUpdates()}
          className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold active:scale-[0.98] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`}
            strokeWidth={2}
          />
          <span>{checkingUpdate ? 'Checking…' : 'Check Now'}</span>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-success)]" strokeWidth={2} />
            <span>Zero telemetry · {APP_NAME} v{APP_VERSION}</span>
          </span>
          <a
            href={`https://github.com/${GITHUB_REPO}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
          >
            <span>{GITHUB_REPO}</span>
            <ExternalLink className="h-3 w-3" strokeWidth={2} />
          </a>
        </div>
      </section>
      <UpdateNoticeModal
        open={updateModalOpen}
        onOpenChange={setUpdateModalOpen}
        updateInfo={remoteUpdate}
        notice={null}
      />
    </div>
  );
}
