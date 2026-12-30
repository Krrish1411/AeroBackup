import { useState } from 'react';
import { Check, FolderCheck, Lock, ShieldCheck } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAppStore } from '../../store/useAppStore';

export default function OnboardingFlow() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [busy, setBusy] = useState(false);

  const tierStatus = useAppStore((s) => s.tierStatus);
  const refreshTierStatus = useAppStore((s) => s.refreshTierStatus);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);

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
        <span className="font-mono-tech text-xs font-medium text-[var(--ink-secondary)]">
          Step {step} of 3
        </span>
        <StatusBadge tone="success" label="100% Offline" />
      </div>

      {step === 1 ? (
        <section className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Lock className="h-5 w-5" strokeWidth={2} />
              </div>
              <div>
                <h2 className="text-base font-semibold">Private &amp; Offline</h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Your memories stay strictly with you.
                </p>
              </div>
            </div>
            <HelpTipButton topic="offline_vault" compact />
          </div>

          <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
            AeroBackup creates one safe, encrypted backup file directly on your phone. No
            cloud uploads, no accounts, and no tracking — ever.
          </p>

          <ul className="space-y-2 text-xs text-[var(--ink-primary)]">
            <li className="rounded-2xl bg-[var(--bg-tonal)] px-3.5 py-3">
              Save photos, videos, WhatsApp media, contacts, call logs, calendar, and apps.
            </li>
            <li className="rounded-2xl bg-[var(--bg-tonal)] px-3.5 py-3">
              Copy the backup file to a PC or USB drive before formatting your phone.
            </li>
          </ul>

          <button
            type="button"
            onClick={() => setStep(2)}
            className="min-h-[48px] w-full cursor-pointer rounded-2xl px-4 text-sm font-semibold active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            Continue
          </button>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <FolderCheck className="h-5 w-5" strokeWidth={2} />
              </div>
              <div>
                <h2 className="text-base font-semibold">Grant Storage Access</h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Needed to find photos, docs &amp; WhatsApp folders.
                </p>
              </div>
            </div>
            <HelpTipButton topic="access_mode" compact />
          </div>

          <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
            Android requires your permission before AeroBackup can read Photos, Documents,
            Downloads, and WhatsApp folders to build your local backup.
          </p>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction(() => aeroBridge.requestAllFilesAccess())}
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-4 text-sm font-medium text-[var(--ink-primary)] active:scale-[0.98]"
            >
              <span>Allow Storage Access</span>
              {tierStatus?.allFilesGranted ? (
                <Check className="h-5 w-5 text-[var(--status-success)]" strokeWidth={2.5} />
              ) : null}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction(() => aeroBridge.requestPermissions())}
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-4 text-sm font-medium text-[var(--ink-primary)] active:scale-[0.98]"
            >
              <span>Allow Contacts, Calls &amp; Calendar</span>
              {tierStatus?.tier1Granted ? (
                <Check className="h-5 w-5 text-[var(--status-success)]" strokeWidth={2.5} />
              ) : null}
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[44px] cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-4 text-sm font-semibold text-[var(--ink-primary)] active:scale-[0.98]"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[48px] flex-1 cursor-pointer rounded-2xl px-4 text-sm font-semibold active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              Continue
            </button>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                style={{ backgroundColor: 'var(--bg-success-soft)', color: 'var(--status-success)' }}
              >
                <ShieldCheck className="h-5 w-5" strokeWidth={2} />
              </div>
              <div>
                <h2 className="text-base font-semibold">Ready to Protect Your Phone</h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Standard Protection is ready to go.
                </p>
              </div>
            </div>
            <HelpTipButton topic="access_mode" compact />
          </div>

          <div className="space-y-2 rounded-2xl bg-[var(--bg-tonal)] p-3.5 text-xs text-[var(--ink-primary)]">
            <div className="flex items-center justify-between gap-2">
              <span>Storage Access</span>
              <StatusBadge
                tone={tierStatus?.allFilesGranted ? 'success' : 'warn'}
                label={tierStatus?.allFilesGranted ? 'Granted' : 'Pending'}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Contacts, Calls &amp; Calendar</span>
              <StatusBadge
                tone={tierStatus?.tier1Granted ? 'success' : 'neutral'}
                label={tierStatus?.tier1Granted ? 'Granted' : 'Optional'}
              />
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            Want SMS text threads and app data folders too? You can enable optional Advanced
            Mode (Shizuku) anytime in Settings.
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[44px] cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-4 text-sm font-semibold text-[var(--ink-primary)] active:scale-[0.98]"
            >
              Back
            </button>
            <button
              type="button"
              onClick={completeOnboarding}
              className="min-h-[48px] flex-1 cursor-pointer rounded-2xl px-4 text-sm font-semibold active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              Start Using AeroBackup
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
