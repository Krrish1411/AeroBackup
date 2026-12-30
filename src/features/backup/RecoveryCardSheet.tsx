import { useState } from 'react';
import { toast } from 'sonner';
import { Download, Eye, EyeOff, Printer, ShieldCheck } from 'lucide-react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { middleTruncate } from '../../lib/formatBytes';

interface RecoveryCardSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  archiveFileName: string;
  passphrase?: string;
  onSaved?: () => void;
}

function renderCardToPng(
  archiveFileName: string,
  dateStr: string,
  passwordValue: string,
  hintValue: string
): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#F6F7F9';
  ctx.fillRect(0, 0, 1080, 720);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0F766E';
  ctx.lineWidth = 6;
  ctx.fillRect(48, 48, 984, 624);
  ctx.strokeRect(48, 48, 984, 624);

  ctx.fillStyle = '#0F766E';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.fillText('AeroBackup Recovery Card', 92, 128);

  ctx.fillStyle = '#475467';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText(`Created: ${dateStr} · Keep a copy OFF your phone`, 92, 168);

  ctx.fillStyle = '#DCE1E8';
  ctx.fillRect(92, 198, 896, 2);

  ctx.fillStyle = '#667085';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('BACKUP FILE', 92, 248);
  ctx.fillStyle = '#11161F';
  ctx.font = '28px monospace';
  ctx.fillText(middleTruncate(archiveFileName, 44), 92, 290);

  ctx.fillStyle = '#667085';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('BACKUP PASSWORD / HINT', 92, 356);
  ctx.fillStyle = '#11161F';
  ctx.font = 'bold 30px monospace';
  ctx.fillText(passwordValue.slice(0, 42), 92, 400);
  if (hintValue.trim()) {
    ctx.fillStyle = '#475467';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText(`Hint: ${hintValue.trim().slice(0, 56)}`, 92, 442);
  }

  ctx.fillStyle = '#DCE1E8';
  ctx.fillRect(92, 476, 896, 2);

  ctx.fillStyle = '#0F766E';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('HOW TO RESTORE AFTER FORMATTING:', 92, 520);
  ctx.fillStyle = '#11161F';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('1. Copy backup file from PC/USB back to Internal Storage/AeroBackup/', 92, 560);
  ctx.fillText('2. Install AeroBackup → tap Restore → select your backup file', 92, 598);
  ctx.fillText('3. Enter your password above and tap Restore Now', 92, 636);

  return canvas.toDataURL('image/png');
}

export function RecoveryCardSheet({
  open,
  onOpenChange,
  archiveFileName,
  passphrase,
  onSaved,
}: RecoveryCardSheetProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [hint, setHint] = useState('');
  const dateStr = new Date().toLocaleDateString();
  const hasPassword = Boolean(passphrase && passphrase.length > 0);
  const displayPassword = hasPassword
    ? showPassword
      ? (passphrase as string)
      : '•'.repeat(Math.min(16, (passphrase as string).length))
    : 'No password set (Unencrypted)';

  const handleSavePng = () => {
    try {
      const valueForCard = hasPassword
        ? showPassword
          ? (passphrase as string)
          : hint.trim()
            ? '(Use your hint below)'
            : '(Hidden — write password here)'
        : 'No password set (Unencrypted)';
      const url = renderCardToPng(archiveFileName, dateStr, valueForCard, hint);
      if (!url) {
        toast.error('Could not generate Recovery Card image.');
        return;
      }
      const link = document.createElement('a');
      link.href = url;
      link.download = 'AeroBackup_Recovery_Card.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onSaved?.();
      toast.success('Recovery Card saved! Keep a copy off this phone.');
    } catch {
      toast.error('Could not save Recovery Card image.');
    }
  };

  const handlePrint = async () => {
    const summary = [
      'AeroBackup Recovery Card',
      `Created: ${dateStr}`,
      `Backup File: ${archiveFileName}`,
      `Password: ${hasPassword ? (showPassword ? passphrase : '(Hidden)') : 'None (Unencrypted)'}`,
      hint.trim() ? `Hint: ${hint.trim()}` : '',
      '1. Copy file from PC/USB back to Internal Storage/AeroBackup/',
      '2. Install AeroBackup -> Restore -> Select file',
      '3. Enter password and tap Restore Now',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (typeof window.print === 'function') {
        window.print();
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(summary);
        toast.success('Recovery Card text copied to clipboard.');
      }
      onSaved?.();
    } catch {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(summary).catch(() => undefined);
        toast.success('Recovery Card text copied to clipboard.');
      }
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Password Recovery Card"
      description="Save or print this card off your phone. AeroBackup cannot recover a lost password."
      footer={
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={handleSavePng}
            className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <Download className="h-4 w-4" strokeWidth={2} />
            <span>Save Card as Image (PNG)</span>
          </button>
          <button
            type="button"
            onClick={() => void handlePrint()}
            className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-tonal)] px-4 text-sm font-semibold active:scale-[0.98]"
          >
            <Printer className="h-4 w-4" strokeWidth={2} />
            <span>Print / Save PDF</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="space-y-3 rounded-2xl border-2 border-[var(--accent)] bg-[var(--bg-tonal)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)]">
              <ShieldCheck className="h-4 w-4" strokeWidth={2} />
              <span>AeroBackup Recovery Card</span>
            </span>
            <span className="text-xs text-[var(--ink-secondary)]">{dateStr}</span>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-[var(--ink-muted)]">Backup File</p>
            <p className="font-mono-tech break-all text-xs font-semibold text-[var(--ink-primary)]">
              {archiveFileName}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <div className="min-w-0">
              <p className="text-xs text-[var(--ink-muted)]">Backup Password</p>
              <p className="font-mono-tech break-all text-sm font-semibold text-[var(--ink-primary)]">
                {displayPassword}
              </p>
            </div>
            {hasPassword ? (
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[var(--bg-tonal)] text-[var(--ink-primary)] active:scale-[0.95]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={2} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={2} />
                )}
              </button>
            ) : null}
          </div>

          <div className="space-y-1">
            <label htmlFor="recovery-hint" className="text-xs font-medium text-[var(--ink-secondary)]">
              Optional Personal Hint (safe to print instead of raw password)
            </label>
            <input
              id="recovery-hint"
              type="text"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="e.g., My old Wi-Fi password + year"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--ink-primary)] outline-none"
            />
          </div>
        </div>

        <ol className="list-decimal space-y-1.5 rounded-2xl bg-[var(--bg-tonal)] py-3 pl-8 pr-4 text-xs leading-relaxed text-[var(--ink-secondary)]">
          <li>Copy your backup file from PC/USB back to Internal Storage/AeroBackup/.</li>
          <li>Install AeroBackup → tap Restore → select your file.</li>
          <li>Enter your password above and tap Restore Now.</li>
        </ol>
      </div>
    </BottomSheet>
  );
}
