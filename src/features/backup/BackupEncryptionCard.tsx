import * as Switch from '@radix-ui/react-switch';
import { Lock } from 'lucide-react';
import {
  measurePassphraseStrength,
  type PassphraseStrength,
} from '../../bridge/cryptoBridge';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { StatusBadge } from '../../components/ui/StatusBadge';

const STRENGTH_LABEL: Record<PassphraseStrength, string> = {
  empty: 'Enter passphrase',
  weak: 'Weak',
  fair: 'Fair',
  strong: 'Strong',
};

const STRENGTH_TONE: Record<PassphraseStrength, 'neutral' | 'danger' | 'warn' | 'success'> = {
  empty: 'neutral',
  weak: 'danger',
  fair: 'warn',
  strong: 'success',
};

interface BackupEncryptionCardProps {
  enabled: boolean;
  onToggle: (next: boolean) => void;
  passphrase: string;
  onPassphraseChange: (val: string) => void;
  confirmPassphrase: string;
  onConfirmChange: (val: string) => void;
  error: string | null;
}

export function BackupEncryptionCard({
  enabled,
  onToggle,
  passphrase,
  onPassphraseChange,
  confirmPassphrase,
  onConfirmChange,
  error,
}: BackupEncryptionCardProps) {
  const strength = measurePassphraseStrength(passphrase);

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Lock className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2} />
              <p className="text-xs font-semibold">Lock Backup With Password</p>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Bank-grade encryption. Auto-enabled for private data.
            </p>
          </div>
          <HelpTipButton topic="encryption_password" compact />
        </div>
        <Switch.Root
          checked={enabled}
          onCheckedChange={onToggle}
          aria-label="Enable archive encryption"
          className="relative h-7 w-12 shrink-0 cursor-pointer rounded-full border border-[var(--border-strong)] transition-colors"
          style={{ backgroundColor: enabled ? 'var(--accent)' : 'var(--bg-surface)' }}
        >
          <Switch.Thumb
            className="block h-5 w-5 rounded-full bg-white shadow transition-transform"
            style={{ transform: enabled ? 'translateX(22px)' : 'translateX(2px)' }}
          />
        </Switch.Root>
      </div>

      {enabled ? (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="enc-passphrase" className="text-xs font-medium text-[var(--ink-secondary)]">
              Password (required to open or restore)
            </label>
            <StatusBadge tone={STRENGTH_TONE[strength]} label={STRENGTH_LABEL[strength]} />
          </div>
          <input
            id="enc-passphrase"
            type="password"
            value={passphrase}
            onChange={(e) => onPassphraseChange(e.target.value)}
            placeholder="Minimum 6 characters"
            autoComplete="new-password"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--ink-primary)] outline-none"
          />
          <input
            type="password"
            value={confirmPassphrase}
            onChange={(e) => onConfirmChange(e.target.value)}
            placeholder="Confirm passphrase"
            aria-label="Confirm archive passphrase"
            autoComplete="new-password"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--ink-primary)] outline-none"
          />
          {error ? <p className="text-xs text-[var(--status-danger)]">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
