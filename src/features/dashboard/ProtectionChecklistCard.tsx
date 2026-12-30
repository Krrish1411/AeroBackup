import { ArchiveRestore, CheckCircle2, Clock, HardDriveUpload } from 'lucide-react';
import type { BackupCategoryId } from '../../bridge/types';
import { useAppStore } from '../../store/useAppStore';
import { useHistoryStore } from '../../store/useHistoryStore';

const TRACKED_CATEGORIES: { id: BackupCategoryId; label: string }[] = [
  { id: 'contacts', label: 'Contacts' },
  { id: 'calls', label: 'Call Logs' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'photos', label: 'Photos' },
  { id: 'videos', label: 'Videos' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'apks', label: 'Apps' },
];

function formatRelativeAge(ts: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function ProtectionChecklistCard() {
  const categoryLastBackedUp = useHistoryStore((s) => s.categoryLastBackedUp);
  const events = useHistoryStore((s) => s.events);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const recentEvents = events.slice(0, 5);

  return (
    <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Protection Checklist</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Track which phone categories have a recent local backup.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('backup')}
          className="min-h-[36px] cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--accent)] active:scale-[0.97]"
        >
          Back up now
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TRACKED_CATEGORIES.map((item) => {
          const ts = categoryLastBackedUp[item.id];
          return (
            <div
              key={item.id}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2 text-xs"
            >
              {ts ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-success)]" strokeWidth={2} />
              ) : (
                <Clock className="h-4 w-4 shrink-0 text-[var(--status-warn)]" strokeWidth={2} />
              )}
              <div className="min-w-0">
                <p className="truncate font-semibold text-[var(--ink-primary)]">{item.label}</p>
                <p className="truncate text-[10px] text-[var(--ink-muted)]">
                  {ts ? formatRelativeAge(ts) : 'Not backed up yet'}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {recentEvents.length > 0 ? (
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
          <p className="text-xs font-semibold text-[var(--ink-secondary)]">
            Backup &amp; Restore History
          </p>
          <ul className="space-y-1.5">
            {recentEvents.map((ev) => (
              <li
                key={ev.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {ev.type === 'backup' ? (
                    <HardDriveUpload className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={2} />
                  ) : (
                    <ArchiveRestore className="h-3.5 w-3.5 shrink-0 text-[var(--status-success)]" strokeWidth={2} />
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--ink-primary)]">
                      {ev.archiveName}
                    </p>
                    <p className="truncate text-[10px] text-[var(--ink-muted)]">{ev.summary}</p>
                  </div>
                </div>
                <span className="shrink-0 text-[10px] text-[var(--ink-muted)]">
                  {formatRelativeAge(ev.timestampMs)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
