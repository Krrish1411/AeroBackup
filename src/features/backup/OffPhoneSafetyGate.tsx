import { useState } from 'react';
import { AlertTriangle, Check, FileKey, ShieldCheck } from 'lucide-react';

interface OffPhoneSafetyGateProps {
  archiveFileName: string;
  hasPassword: boolean;
  onOpenRecoveryCard?: () => void;
  onOpenPcTransfer: () => void;
}

export function OffPhoneSafetyGate({
  archiveFileName,
  hasPassword,
  onOpenRecoveryCard,
  onOpenPcTransfer,
}: OffPhoneSafetyGateProps) {
  const [copiedOffPhone, setCopiedOffPhone] = useState(false);
  const [savedPassword, setSavedPassword] = useState(false);
  const [verifiedHealthy, setVerifiedHealthy] = useState(false);

  const allSafe = copiedOffPhone && (!hasPassword || savedPassword) && verifiedHealthy;

  return (
    <div
      className="space-y-3 rounded-2xl border p-4 transition-colors"
      style={{
        backgroundColor: allSafe ? 'var(--bg-success-soft)' : 'var(--bg-warn-soft)',
        borderColor: allSafe ? 'var(--status-success)' : 'var(--status-warn)',
      }}
    >
      <div className="flex items-start gap-2.5">
        {allSafe ? (
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-success)]" strokeWidth={2} />
        ) : (
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-warn)]" strokeWidth={2} />
        )}
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-[var(--ink-primary)]">
            {allSafe ? 'Safe to Format Your Phone' : "Don't Format Your Phone Yet!"}
          </p>
          <p className="text-xs leading-relaxed text-[var(--ink-primary)]">
            {allSafe
              ? 'All off-phone safety checks are confirmed.'
              : 'Formatting erases internal storage. Confirm every box below before resetting:'}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <CheckRow
          checked={copiedOffPhone}
          onToggle={() => setCopiedOffPhone((v) => !v)}
          label={`I copied ${archiveFileName} from Internal Storage/AeroBackup/ onto my PC, USB drive, or SD card.`}
        />

        {hasPassword ? (
          <div className="space-y-2">
            <CheckRow
              checked={savedPassword}
              onToggle={() => setSavedPassword((v) => !v)}
              label="I saved or wrote down my Backup Password / Recovery Card off this phone."
            />
            {onOpenRecoveryCard ? (
              <button
                type="button"
                onClick={onOpenRecoveryCard}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.98]"
              >
                <FileKey className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
                <span>Open Recovery Card</span>
              </button>
            ) : null}
          </div>
        ) : null}

        <CheckRow
          checked={verifiedHealthy}
          onToggle={() => setVerifiedHealthy((v) => !v)}
          label="I verified the backup file is healthy (or will verify before wiping)."
        />
      </div>

      <button
        type="button"
        onClick={onOpenPcTransfer}
        className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.98]"
      >
        Copy to PC Now
      </button>
    </div>
  );
}

function CheckRow({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex min-h-[48px] w-full cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-left text-xs font-medium text-[var(--ink-primary)] active:scale-[0.99]"
    >
      <span
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
        style={{
          backgroundColor: checked ? 'var(--status-success)' : 'var(--bg-tonal)',
          borderColor: checked ? 'var(--status-success)' : 'var(--border-strong)',
          color: '#FFFFFF',
        }}
      >
        {checked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
      </span>
      <span className="leading-relaxed">{label}</span>
    </button>
  );
}
