import { FileSearch, MessageSquare } from 'lucide-react';

interface FormattedPhoneBannerProps {
  onImport: () => void;
  onOpenWhatsAppGuide: () => void;
}

export function FormattedPhoneBanner({
  onImport,
  onOpenWhatsAppGuide,
}: FormattedPhoneBannerProps) {
  return (
    <section
      className="flex flex-col gap-3 rounded-3xl border border-[var(--border-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between"
      style={{ backgroundColor: 'var(--bg-tonal)' }}
    >
      <div className="space-y-0.5">
        <p className="text-sm font-semibold text-[var(--ink-primary)]">
          Restoring a Formatted Phone?
        </p>
        <p className="text-xs text-[var(--ink-secondary)]">
          Copy your backup file back from PC/USB, then restore AeroBackup BEFORE opening WhatsApp.
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button
          type="button"
          onClick={onImport}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold active:scale-[0.97]"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          <FileSearch className="h-4 w-4" strokeWidth={2} />
          <span>Import Backup File</span>
        </button>
        <button
          type="button"
          onClick={onOpenWhatsAppGuide}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.97]"
        >
          <MessageSquare className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
          <span>WhatsApp Restore Guide</span>
        </button>
      </div>
    </section>
  );
}
