import { useEffect, useState } from 'react';
import { Fingerprint, Lock, XCircle } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import { biometricBridge } from '../../bridge/biometricBridge';
import type { JobProgressEvent } from '../../bridge/types';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { formatBytes } from '../../lib/formatBytes';

interface RestoreProgressSheetProps {
  open: boolean;
  title: string;
  progress: JobProgressEvent | null;
  onCancel: () => void;
}

export function RestoreProgressSheet({
  open,
  title,
  progress,
  onCancel,
}: RestoreProgressSheetProps) {
  const percent = progress ? Math.max(0, Math.min(100, Math.round(progress.percent))) : 0;
  const speedText =
    progress && progress.speedBytesPerSec > 0
      ? `${formatBytes(progress.speedBytesPerSec)}/s`
      : 'Calculating…';

  return (
    <BottomSheet
      open={open}
      onOpenChange={() => undefined}
      title={title}
      description="Running safely in the foreground. Keep the app open or cancel at any time."
      footer={
        <button
          type="button"
          onClick={() => {
            if (progress?.jobId && progress.jobId !== 'pending') {
              void aeroBridge.cancelJob(progress.jobId).catch(() => undefined);
            }
            onCancel();
          }}
          className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-sm font-semibold text-[var(--status-danger)] active:scale-[0.98]"
        >
          <XCircle className="h-4 w-4" strokeWidth={2} />
          <span>Cancel</span>
        </button>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="truncate font-medium text-[var(--ink-primary)]">
            {progress?.currentItem || 'Starting…'}
          </span>
          <span className="font-mono-tech tabular-nums shrink-0 font-semibold text-[var(--accent)]">
            {percent}%
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full"
            style={{
              width: `${percent}%`,
              backgroundColor: 'var(--accent)',
              transition: 'width 200ms var(--ease-enter)',
            }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
          <span className="font-mono-tech tabular-nums">
            {formatBytes(progress?.processedBytes ?? 0)} / {formatBytes(progress?.totalBytes ?? 0)}
          </span>
          <span className="font-mono-tech tabular-nums">{speedText}</span>
        </div>
      </div>
    </BottomSheet>
  );
}

interface PassphrasePromptSheetProps {
  open: boolean;
  error: string | null;
  onSubmit: (passphrase: string) => void;
  onClose: () => void;
}

export function PassphrasePromptSheet({
  open,
  error,
  onSubmit,
  onClose,
}: PassphrasePromptSheetProps) {
  const [value, setValue] = useState('');
  const [hasSavedBio, setHasSavedBio] = useState(false);
  const [unlockingBio, setUnlockingBio] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setBioError(null);
      return;
    }
    let mounted = true;
    void biometricBridge.hasSavedPassphrase().then((saved) => {
      if (mounted) setHasSavedBio(saved);
    });
    return () => {
      mounted = false;
    };
  }, [open]);

  const handleFingerprintUnlock = async () => {
    setUnlockingBio(true);
    setBioError(null);
    try {
      const pw = await biometricBridge.unlockPassphrase();
      onSubmit(pw);
      setValue('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Fingerprint unlock failed.';
      if (msg !== 'Cancelled') setBioError(msg);
    } finally {
      setUnlockingBio(false);
    }
  };

  const handleSubmit = () => {
    if (!value) return;
    onSubmit(value);
    setValue('');
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setValue('');
          onClose();
        }
      }}
      title="Password Required"
      description="Enter the password used when this backup file was created."
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setValue('');
              onClose();
            }}
            className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-sm font-medium active:scale-[0.98]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!value}
            onClick={handleSubmit}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold active:scale-[0.98] disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <Lock className="h-4 w-4" strokeWidth={2} />
            <span>Unlock</span>
          </button>
        </div>
      }
    >
      <div className="space-y-2.5">
        {hasSavedBio ? (
          <button
            type="button"
            disabled={unlockingBio}
            onClick={() => void handleFingerprintUnlock()}
            className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-4 text-sm font-semibold text-[var(--accent)] active:scale-[0.98] disabled:opacity-50"
          >
            <Fingerprint className="h-5 w-5" strokeWidth={2} />
            <span>{unlockingBio ? 'Verifying…' : 'Unlock with Fingerprint'}</span>
          </button>
        ) : null}
        <div className="flex items-center justify-end">
          <HelpTipButton topic="encryption_password" />
        </div>
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSubmit();
          }}
          placeholder="Archive passphrase"
          aria-label="Archive passphrase"
          autoComplete="current-password"
          className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--ink-primary)] outline-none"
        />
        {bioError ? <p className="text-xs text-[var(--status-danger)]">{bioError}</p> : null}
        {error ? <p className="text-xs text-[var(--status-danger)]">{error}</p> : null}
      </div>
    </BottomSheet>
  );
}
