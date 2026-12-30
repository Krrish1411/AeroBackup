import { Calendar, CheckCircle2, Image as ImageIcon, Phone, Users, X } from 'lucide-react';
import { openSystemApp, type SystemAppTarget } from '../../bridge/systemRestoreBridge';
import type { RestoreMode } from '../../bridge/types';

export interface RestoreReceipt {
  summaryText: string;
  mode: RestoreMode;
  completedAtMs: number;
  archiveName: string;
  contactsInserted: number;
  contactsSkipped: number;
  callLogsInserted: number;
  calendarInserted: number;
  smsRestored?: number;
  smsSkipped?: number;
  mediaRestored: number;
  mediaSkipped: number;
  appsInstalled: number;
  appDataBuckets: number;
}

interface RestoreVerificationReceiptProps {
  receipt: RestoreReceipt;
  onDismiss: () => void;
}

export function RestoreVerificationReceipt({
  receipt,
  onDismiss,
}: RestoreVerificationReceiptProps) {
  const skippedTotal = receipt.mediaSkipped + receipt.contactsSkipped + (receipt.smsSkipped ?? 0);
  const verifyActions: { target: SystemAppTarget; label: string; icon: typeof Users; show: boolean }[] = [
    { target: 'contacts', label: 'Open Contacts', icon: Users, show: receipt.contactsInserted > 0 },
    { target: 'dialer', label: 'Open Phone Dialer', icon: Phone, show: receipt.callLogsInserted > 0 },
    { target: 'gallery', label: 'Open Gallery', icon: ImageIcon, show: receipt.mediaRestored > 0 },
    { target: 'calendar', label: 'Open Calendar', icon: Calendar, show: receipt.calendarInserted > 0 },
  ];
  const visibleActions = verifyActions.filter((a) => a.show);

  return (
    <section
      className="space-y-3 rounded-2xl border p-4"
      style={{
        borderColor: 'var(--status-success)',
        backgroundColor: 'var(--bg-surface)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--status-success)]" strokeWidth={2} />
          <div>
            <p className="text-sm font-semibold text-[var(--ink-primary)]">
              Restore Complete — Verify Your Data
            </p>
            <p className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
              {receipt.archiveName} ·{' '}
              {new Date(receipt.completedAtMs).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss receipt"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--ink-muted)] active:scale-[0.95]"
        >
          <X className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
        {receipt.contactsInserted > 0 ? (
          <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1">
            {receipt.contactsInserted} Contacts Imported
          </span>
        ) : null}
        {receipt.callLogsInserted > 0 ? (
          <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1">
            {receipt.callLogsInserted} Call Logs Restored
          </span>
        ) : null}
        {receipt.calendarInserted > 0 ? (
          <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1">
            {receipt.calendarInserted} Calendar Events Added
          </span>
        ) : null}
        {(receipt.smsRestored ?? 0) > 0 ? (
          <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1">
            {receipt.smsRestored} SMS Threads Restored
          </span>
        ) : null}
        {receipt.mediaRestored > 0 ? (
          <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1">
            {receipt.mediaRestored} Files Restored (Gallery Synced)
          </span>
        ) : null}
        {receipt.appsInstalled > 0 ? (
          <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1">
            {receipt.appsInstalled} App Bundles
          </span>
        ) : null}
        {receipt.appDataBuckets > 0 ? (
          <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1">
            {receipt.appDataBuckets} App Data Buckets
          </span>
        ) : null}
        {skippedTotal > 0 ? (
          <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[var(--ink-muted)]">
            {skippedTotal} Already Present (Skipped)
          </span>
        ) : null}
      </div>

      {visibleActions.length > 0 ? (
        <div className="flex flex-wrap gap-2 pt-0.5">
          {visibleActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.target}
                type="button"
                onClick={() => void openSystemApp(act.target)}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.97]"
              >
                <Icon className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} />
                <span>{act.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
