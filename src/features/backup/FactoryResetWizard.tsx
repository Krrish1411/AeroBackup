import { useEffect, useState } from 'react';
import { Check, CheckCircle2, HardDriveUpload, ShieldCheck } from 'lucide-react';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatBytes } from '../../lib/formatBytes';
import { useAppStore } from '../../store/useAppStore';
import { ALL_TIER1_CATEGORIES, useBackupStore } from '../../store/useBackupStore';
import { BACKUP_CATEGORIES } from './backupCategories';
import { BackupEncryptionCard } from './BackupEncryptionCard';
import { BackupSizeEstimate } from './BackupSizeEstimate';
import { OffPhoneSafetyGate } from './OffPhoneSafetyGate';
import { RecoveryCardSheet } from './RecoveryCardSheet';

interface FactoryResetWizardProps {
  passphrase: string;
  confirmPassphrase: string;
  onPassphraseChange: (val: string) => void;
  onConfirmChange: (val: string) => void;
  onEncryptionChange: (enabled: boolean) => void;
  encryptEnabled: boolean;
}

export function FactoryResetWizard({
  passphrase,
  confirmPassphrase,
  onPassphraseChange,
  onConfirmChange,
  onEncryptionChange,
  encryptEnabled,
}: FactoryResetWizardProps) {
  const tierStatus = useAppStore((s) => s.tierStatus);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openArchiveInRestore = useAppStore((s) => s.openArchiveInRestore);

  const selected = useBackupStore((s) => s.selectedCategories);
  const lastArchive = useBackupStore((s) => s.lastArchive);
  const isRunning = useBackupStore((s) => s.isRunning);
  const toggleCategory = useBackupStore((s) => s.toggleCategory);
  const setCategories = useBackupStore((s) => s.setCategories);
  const startBackup = useBackupStore((s) => s.startBackup);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [waChecked, setWaChecked] = useState(false);
  const [loginsChecked, setLoginsChecked] = useState(false);
  const [startedRun, setStartedRun] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [recoveryOpen, setRecoveryOpen] = useState(false);

  const isAdvanced = tierStatus?.activeTier === 2;

  useEffect(() => {
    if (step === 2) {
      const defaults = isAdvanced
        ? [...ALL_TIER1_CATEGORIES, 'sms' as const]
        : [...ALL_TIER1_CATEGORIES];
      setCategories(defaults);
    }
  }, [step, isAdvanced, setCategories]);

  useEffect(() => {
    if (step === 3) {
      onEncryptionChange(true);
    }
  }, [step, onEncryptionChange]);

  useEffect(() => {
    if (startedRun && !isRunning && lastArchive) {
      setStep(4);
      setStartedRun(false);
    }
  }, [startedRun, isRunning, lastArchive]);

  const handleStartFullBackup = () => {
    if (encryptEnabled) {
      if (passphrase.length < 6) {
        setPwError('Password must be at least 6 characters.');
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setPwError('Passwords do not match.');
        return;
      }
    }
    setPwError(null);
    setStartedRun(true);
    void startBackup(encryptEnabled ? passphrase : undefined);
  };

  return (
    <section className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-tech text-xs font-medium text-[var(--ink-secondary)]">
          Format Phone Survival · Step {step} of 4
        </span>
        <StatusBadge tone="accent" label="Guided Mode" />
      </div>

      {step === 1 ? (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Prepare WhatsApp &amp; Accounts</h2>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Do these two quick checks before creating your reset backup so nothing gets left behind.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="flex min-h-[48px] items-center justify-between gap-2 rounded-2xl bg-[var(--bg-tonal)] px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => setWaChecked((v) => !v)}
                className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-3 text-left text-xs font-medium text-[var(--ink-primary)]"
              >
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                  style={{
                    backgroundColor: waChecked ? 'var(--accent)' : 'var(--bg-surface)',
                    borderColor: waChecked ? 'var(--accent)' : 'var(--border-strong)',
                    color: 'var(--accent-ink)',
                  }}
                >
                  {waChecked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
                </span>
                <span>I tapped Back Up inside WhatsApp (Settings → Chats → Chat backup)</span>
              </button>
              <HelpTipButton topic="whatsapp_backup" compact />
            </div>

            <button
              type="button"
              onClick={() => setLoginsChecked((v) => !v)}
              className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-2xl bg-[var(--bg-tonal)] px-3.5 py-2.5 text-left text-xs font-medium text-[var(--ink-primary)]"
            >
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                style={{
                  backgroundColor: loginsChecked ? 'var(--accent)' : 'var(--bg-surface)',
                  borderColor: loginsChecked ? 'var(--accent)' : 'var(--border-strong)',
                  color: 'var(--accent-ink)',
                }}
              >
                {loginsChecked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
              </span>
              <span>I know my Google/banking login passwords (Android locks private app logins)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setStep(2)}
            className="min-h-[48px] w-full cursor-pointer rounded-2xl px-4 text-sm font-semibold active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            Next: Select Everything
          </button>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Select Full-Phone Backup</h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Everything safe to save is pre-selected. Tap any item to customize.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
            {BACKUP_CATEGORIES.filter((c) => !c.tier2 || isAdvanced).map((cat) => {
              const active = selected.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleCategory(cat.id)}
                  className="flex min-h-[52px] cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 text-left text-xs font-medium active:scale-[0.98]"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-tonal)',
                  }}
                >
                  <span className="truncate">{cat.label}</span>
                  {active ? <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2.5} /> : null}
                </button>
              );
            })}
          </div>

          <BackupSizeEstimate selected={selected} />

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[44px] cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-4 text-sm font-semibold active:scale-[0.98]"
            >
              Back
            </button>
            <button
              type="button"
              disabled={selected.length === 0}
              onClick={() => setStep(3)}
              className="min-h-[48px] flex-1 cursor-pointer rounded-2xl px-4 text-sm font-semibold active:scale-[0.98] disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              Next: Lock Backup
            </button>
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Lock With a Password</h2>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              We&apos;ll let you save a printable Recovery Card right after the backup finishes.
            </p>
          </div>

          <BackupEncryptionCard
            enabled={encryptEnabled}
            onToggle={(next) => {
              onEncryptionChange(next);
              if (!next) setPwError(null);
            }}
            passphrase={passphrase}
            onPassphraseChange={(val) => {
              onPassphraseChange(val);
              if (pwError) setPwError(null);
            }}
            confirmPassphrase={confirmPassphrase}
            onConfirmChange={(val) => {
              onConfirmChange(val);
              if (pwError) setPwError(null);
            }}
            error={pwError}
          />

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[44px] cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-4 text-sm font-semibold active:scale-[0.98]"
            >
              Back
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={handleStartFullBackup}
              className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold active:scale-[0.98] disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <HardDriveUpload className="h-4 w-4" strokeWidth={2} />
              <span>Start Full Backup</span>
            </button>
          </div>
        </div>
      ) : null}

      {step === 4 && lastArchive ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl bg-[var(--bg-success-soft)] p-4">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-success)]" strokeWidth={2} />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-[var(--ink-primary)]">
                Backup File Created
              </p>
              <p className="font-mono-tech break-all text-xs text-[var(--ink-secondary)]">
                {lastArchive.fileName} ({formatBytes(lastArchive.totalStoredBytes)})
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Saved in Internal Storage/AeroBackup/
              </p>
            </div>
          </div>

          <OffPhoneSafetyGate
            archiveFileName={lastArchive.fileName}
            hasPassword={encryptEnabled && Boolean(passphrase)}
            onOpenRecoveryCard={() => setRecoveryOpen(true)}
            onOpenPcTransfer={() => setActiveTab('settings')}
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => openArchiveInRestore(lastArchive.filePath)}
              className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-tonal)] px-4 text-sm font-semibold active:scale-[0.98]"
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={2} />
              <span>Verify Archive</span>
            </button>
          </div>

          <RecoveryCardSheet
            open={recoveryOpen}
            onOpenChange={setRecoveryOpen}
            archiveFileName={lastArchive.fileName}
            passphrase={encryptEnabled ? passphrase : undefined}
          />
        </div>
      ) : null}
    </section>
  );
}
