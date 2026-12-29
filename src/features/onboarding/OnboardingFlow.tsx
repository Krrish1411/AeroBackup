import { useState } from 'react';
import { Check, Moon, Palette, ShieldCheck, Sun, Zap } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import { useAppStore } from '../../store/useAppStore';
import { useThemeStore, type AccentPreset } from '../../store/useThemeStore';
import { StatusBadge } from '../../components/ui/StatusBadge';

const ACCENTS: { id: AccentPreset; label: string }[] = [
  { id: 'teal', label: 'Industrial Teal' },
  { id: 'cobalt', label: 'Signal Cobalt' },
  { id: 'emerald', label: 'Vault Emerald' },
  { id: 'amber', label: 'Forge Amber' },
  { id: 'slate', label: 'Monochrome Steel' },
];

export default function OnboardingFlow() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [busy, setBusy] = useState(false);

  const tierStatus = useAppStore((s) => s.tierStatus);
  const refreshTierStatus = useAppStore((s) => s.refreshTierStatus);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);

  const accent = useThemeStore((s) => s.accent);
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const setAccent = useThemeStore((s) => s.setAccent);
  const setMode = useThemeStore((s) => s.setMode);

  const runAction = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await refreshTierStatus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-tech text-xs font-medium text-[var(--ink-muted)]">
          Step {step} of 3
        </span>
        <StatusBadge tone="success" label="Zero Telemetry" />
      </div>

      {step === 1 ? (
        <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <ShieldCheck className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-semibold">Storage & Core Permissions</h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                100% offline A-to-Z backup directly on your phone.
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
            AeroBackup needs All Files Access plus optional SMS, Call Log, and
            Contacts permissions to pack lossless archives locally. Nothing is
            ever uploaded.
          </p>

          <div className="space-y-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction(() => aeroBridge.requestAllFilesAccess())}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-sm font-medium active:scale-[0.98]"
            >
              <span>Grant All Files Access</span>
              {tierStatus?.allFilesGranted ? (
                <Check className="h-4 w-4 text-[var(--status-success)]" />
              ) : null}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction(() => aeroBridge.requestPermissions())}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-sm font-medium active:scale-[0.98]"
            >
              <span>Grant SMS, Calls & Contacts</span>
              {tierStatus?.tier1Granted ? (
                <Check className="h-4 w-4 text-[var(--status-success)]" />
              ) : null}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setStep(2)}
            className="min-h-[44px] w-full cursor-pointer rounded-xl px-4 text-sm font-semibold active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            Continue
          </button>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Zap className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-semibold">Optional Tier 2 Shizuku</h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Unlocks Android/data, OBB, and silent batch APK installs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <StatusBadge
              tone={tierStatus?.shizukuInstalled ? 'success' : 'warn'}
              label={
                tierStatus?.shizukuInstalled ? 'Shizuku Detected' : 'Shizuku Not Installed'
              }
            />
          </div>

          {tierStatus?.shizukuInstalled ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction(() => aeroBridge.requestShizukuPermission())}
              className="min-h-[44px] w-full cursor-pointer rounded-xl px-4 text-sm font-semibold active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              {tierStatus.shizukuGranted ? 'Shizuku Granted' : 'Grant Shizuku Access'}
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setStep(3)}
            className="min-h-[44px] w-full cursor-pointer rounded-xl border px-4 text-sm font-semibold active:scale-[0.98]"
            style={
              tierStatus?.shizukuGranted
                ? {
                    backgroundColor: 'var(--accent)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent-ink)',
                  }
                : {
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }
            }
          >
            {tierStatus?.shizukuGranted
              ? 'Continue with Tier 2'
              : 'Skip for now — Use Tier 1'}
          </button>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Palette className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-base font-semibold">Make It Yours</h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Pick light or dark mode and your preferred WCAG-AA accent.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-sm font-medium active:scale-[0.98]"
          >
            <span>Appearance: {resolvedTheme === 'dark' ? 'Dark' : 'Light'}</span>
            {resolvedTheme === 'dark' ? (
              <Sun className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>

          <div className="flex flex-wrap gap-2">
            {ACCENTS.map((item) => {
              const active = item.id === accent;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAccent(item.id)}
                  className="min-h-[44px] cursor-pointer rounded-full border px-4 text-sm font-medium active:scale-[0.97]"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent-ink)' : 'var(--ink-primary)',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={completeOnboarding}
            className="min-h-[44px] w-full cursor-pointer rounded-xl px-4 text-sm font-semibold active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            Start Using AeroBackup
          </button>
        </section>
      ) : null}
    </div>
  );
}
