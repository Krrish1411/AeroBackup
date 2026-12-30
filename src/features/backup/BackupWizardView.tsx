import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import * as Switch from '@radix-ui/react-switch';
import { Check, HardDriveUpload, ShieldAlert } from 'lucide-react';
import { hasSensitiveCategories } from '../../bridge/cryptoBridge';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { SlidingTabs } from '../../components/ui/SlidingTabs';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAppStore } from '../../store/useAppStore';
import {
  ALL_TIER1_CATEGORIES,
  RESCUE_PRESET,
  useBackupStore,
} from '../../store/useBackupStore';
import { BACKUP_CATEGORIES, PACKING_PROFILES } from './backupCategories';
import { BackupEncryptionCard } from './BackupEncryptionCard';
import { BackupProgressSheet } from './BackupProgressSheet';
import { BackupSizeEstimate } from './BackupSizeEstimate';
import { CustomFoldersPicker } from './CustomFoldersPicker';
import { FactoryResetWizard } from './FactoryResetWizard';
import { IncrementalSnapshotCard } from './IncrementalSnapshotCard';
import { TransferHubCard } from '../settings/TransferHubCard';

const MODE_TABS = [
  { id: 'standard', label: 'Standard' },
  { id: 'factory_reset', label: 'Format Phone' },
  { id: 'pc_transfer', label: 'Send to PC' },
] as const;

const INVALID_NAME_REGEX = /[<>:"/\\|?*]/;

export default function BackupWizardView() {
  const backupMode = useAppStore((s) => s.backupMode);
  const setBackupMode = useAppStore((s) => s.setBackupMode);
  const tierStatus = useAppStore((s) => s.tierStatus);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const selected = useBackupStore((s) => s.selectedCategories);
  const level = useBackupStore((s) => s.compressionLevel);
  const photoSaver = useBackupStore((s) => s.enableLosslessJxl);
  const archiveName = useBackupStore((s) => s.archiveName);
  const isRunning = useBackupStore((s) => s.isRunning);
  const toggleCategory = useBackupStore((s) => s.toggleCategory);
  const setCategories = useBackupStore((s) => s.setCategories);
  const setCompressionLevel = useBackupStore((s) => s.setCompressionLevel);
  const setEnableLosslessJxl = useBackupStore((s) => s.setEnableLosslessJxl);
  const setArchiveName = useBackupStore((s) => s.setArchiveName);
  const startBackup = useBackupStore((s) => s.startBackup);

  const [nameError, setNameError] = useState<string | null>(null);
  const [encryptOverride, setEncryptOverride] = useState<boolean | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [passphraseError, setPassphraseError] = useState<string | null>(null);
  const [quickUpdate, setQuickUpdate] = useState(false);
  const [baseArchivePath, setBaseArchivePath] = useState('');

  const encryptEnabled = encryptOverride ?? hasSensitiveCategories(selected);
  const isAdvanced = tierStatus?.activeTier === 2;
  const freeBytes =
    tierStatus &&
    typeof tierStatus.totalCapacityBytes === 'number' &&
    typeof tierStatus.usedBytes === 'number'
      ? Math.max(0, tierStatus.totalCapacityBytes - tierStatus.usedBytes)
      : null;
  const isLowSpace = freeBytes !== null && freeBytes > 0 && freeBytes < 500 * 1024 * 1024;

  const validateAndStart = () => {
    const clean = archiveName.trim();
    if (!clean) {
      setNameError('Backup filename is required.');
      return;
    }
    if (INVALID_NAME_REGEX.test(clean) || clean.includes('..')) {
      setNameError('Filename cannot contain slashes, "..", or special characters.');
      return;
    }
    if (encryptEnabled) {
      if (passphrase.length < 6) {
        setPassphraseError('Password must be at least 6 characters.');
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setPassphraseError('Passwords do not match.');
        return;
      }
    }
    setNameError(null);
    setPassphraseError(null);
    void startBackup(
      encryptEnabled ? passphrase : undefined,
      quickUpdate && baseArchivePath ? baseArchivePath : undefined
    );
  };

  const handleNameKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      validateAndStart();
    }
  };

  return (
    <div className="space-y-4">
      <SlidingTabs
        items={MODE_TABS}
        value={backupMode}
        onChange={setBackupMode}
        ariaLabel="Backup mode"
      />

      {backupMode === 'pc_transfer' ? (
        <TransferHubCard />
      ) : backupMode === 'factory_reset' ? (
        <FactoryResetWizard
          passphrase={passphrase}
          confirmPassphrase={confirmPassphrase}
          onPassphraseChange={setPassphrase}
          onConfirmChange={setConfirmPassphrase}
          encryptEnabled={encryptEnabled}
          onEncryptionChange={setEncryptOverride}
        />
      ) : (
        <>
          <section className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">What to Back Up</h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Saved privately in Internal Storage/AeroBackup/
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCategories([...RESCUE_PRESET])}
                  className="min-h-[44px] cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-3 text-xs font-semibold active:scale-[0.97]"
                >
                  Essential Rescue
                </button>
                <button
                  type="button"
                  onClick={() => setCategories([...ALL_TIER1_CATEGORIES])}
                  className="min-h-[44px] cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-3 text-xs font-medium active:scale-[0.97]"
                >
                  Everything
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
              {BACKUP_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const locked = Boolean(cat.tier2 && !isAdvanced);
                const active = selected.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      if (locked) {
                        setActiveTab('settings');
                        return;
                      }
                      toggleCategory(cat.id);
                    }}
                    className="flex min-h-[76px] cursor-pointer flex-col items-start justify-between gap-2 rounded-2xl border p-3 text-left active:scale-[0.98]"
                    style={{
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-tonal)',
                    }}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <Icon
                        className="h-4 w-4 shrink-0"
                        style={{ color: active ? 'var(--accent)' : 'var(--ink-secondary)' }}
                        strokeWidth={1.75}
                      />
                      {active && !locked ? (
                        <Check className="h-4 w-4 text-[var(--accent)]" strokeWidth={2.5} />
                      ) : locked ? (
                        <ShieldAlert className="h-4 w-4 text-[var(--status-warn)]" strokeWidth={2} />
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[var(--ink-primary)]">{cat.label}</p>
                      <p className="text-xs text-[var(--ink-secondary)]">{cat.desc}</p>
                      {cat.badge ? (
                        <StatusBadge
                          tone={locked ? 'warn' : (cat.badgeTone ?? 'neutral')}
                          label={cat.badge}
                          className="mt-1"
                        />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {selected.includes('custom_folders') ? <CustomFoldersPicker /> : null}
          </section>

          <section className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--ink-primary)]">Packing Speed</p>
              <SlidingTabs
                items={PACKING_PROFILES}
                value={String(level) as '1' | '6' | '12'}
                onChange={(val) => setCompressionLevel(Number(val) as 1 | 6 | 12)}
                ariaLabel="Packing speed"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
              <div className="flex min-w-0 items-center gap-1.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold">Keep Original Photo Quality</p>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Saves space on photos without blurring or shrinking them.
                  </p>
                </div>
                <HelpTipButton topic="lossless_compression" compact />
              </div>
              <Switch.Root
                checked={photoSaver}
                onCheckedChange={setEnableLosslessJxl}
                aria-label="Enable lossless photo space saving"
                className="relative h-7 w-12 shrink-0 cursor-pointer rounded-full border border-[var(--border-strong)] transition-colors"
                style={{ backgroundColor: photoSaver ? 'var(--accent)' : 'var(--bg-surface)' }}
              >
                <Switch.Thumb
                  className="block h-5 w-5 rounded-full bg-white shadow transition-transform"
                  style={{ transform: photoSaver ? 'translateX(22px)' : 'translateX(2px)' }}
                />
              </Switch.Root>
            </div>

            <BackupEncryptionCard
              enabled={encryptEnabled}
              onToggle={(next) => {
                setEncryptOverride(next);
                if (!next) setPassphraseError(null);
              }}
              passphrase={passphrase}
              onPassphraseChange={(val) => {
                setPassphrase(val);
                if (passphraseError) setPassphraseError(null);
              }}
              confirmPassphrase={confirmPassphrase}
              onConfirmChange={(val) => {
                setConfirmPassphrase(val);
                if (passphraseError) setPassphraseError(null);
              }}
              error={passphraseError}
            />

            <IncrementalSnapshotCard
              enabled={quickUpdate}
              onToggle={setQuickUpdate}
              baseArchivePath={baseArchivePath}
              onBaseArchiveChange={setBaseArchivePath}
            />

            <BackupSizeEstimate selected={selected} />

            <div className="space-y-1.5">
              <label htmlFor="archive-name" className="text-xs font-semibold">
                Backup Filename
              </label>
              <input
                id="archive-name"
                type="text"
                value={archiveName}
                onChange={(e) => {
                  setArchiveName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                onKeyDown={handleNameKeyDown}
                onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' })}
                className="font-mono-tech min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-tonal)] px-3 text-xs text-[var(--ink-primary)] outline-none"
              />
              {nameError ? <p className="text-xs text-[var(--status-danger)]">{nameError}</p> : null}
            </div>

            {isLowSpace ? (
              <div
                className="flex flex-col gap-2 rounded-2xl border border-[var(--status-warn)] p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                style={{ backgroundColor: 'var(--bg-warn-soft)' }}
              >
                <p className="text-[var(--ink-primary)]">
                  Low phone space (&lt; 500 MB free). Use PC Transfer → Direct-to-PC Live Backup to save straight to your PC using 0 MB phone space.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="min-h-[44px] shrink-0 cursor-pointer rounded-xl border border-[var(--status-warn)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--status-warn)] active:scale-[0.97]"
                >
                  Open PC Link
                </button>
              </div>
            ) : null}

            <button
              type="button"
              disabled={isRunning || selected.length === 0}
              onClick={validateAndStart}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <HardDriveUpload className="h-4 w-4" strokeWidth={2} />
              <span>Start Backup ({selected.length})</span>
            </button>
          </section>
        </>
      )}

      <BackupProgressSheet passphrase={encryptEnabled ? passphrase : undefined} />
    </div>
  );
}
