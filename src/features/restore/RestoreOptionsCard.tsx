import { useMemo } from 'react';
import * as Switch from '@radix-ui/react-switch';
import type {
  ManifestEntry,
  RestoreConflictPolicy,
  RestoreMode,
} from '../../bridge/types';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { SlidingTabs } from '../../components/ui/SlidingTabs';

const MODE_TABS = [
  { id: 'system', label: 'System & Original Folders' },
  { id: 'folder', label: 'Safe Folder Only' },
] as const;

const CONFLICT_OPTIONS: { id: RestoreConflictPolicy; label: string }[] = [
  { id: 'skip', label: 'Skip Identical' },
  { id: 'rename', label: 'Rename' },
  { id: 'overwrite', label: 'Overwrite' },
];

interface RestoreOptionsCardProps {
  entries: ManifestEntry[];
  mode: RestoreMode;
  onModeChange: (next: RestoreMode) => void;
  conflictPolicy: RestoreConflictPolicy;
  onConflictPolicyChange: (next: RestoreConflictPolicy) => void;
  restoreSms: boolean;
  onRestoreSmsChange: (next: boolean) => void;
  isTier2: boolean;
}

export function RestoreOptionsCard({
  entries,
  mode,
  onModeChange,
  conflictPolicy,
  onConflictPolicyChange,
  restoreSms,
  onRestoreSmsChange,
  isTier2,
}: RestoreOptionsCardProps) {
  const impact = useMemo(() => {
    const hasContacts = entries.some((e) => e.archivePath === 'meta/contacts.json');
    const hasCalls = entries.some((e) => e.archivePath === 'meta/call_logs.json');
    const hasCalendar = entries.some((e) => e.archivePath === 'meta/calendar_events.json');
    const hasSms = entries.some((e) => e.archivePath === 'meta/sms_threads.json');
    const mediaCount = entries.filter((e) =>
      /^(photos|videos|docs|downloads|recordings|custom|whatsapp|purged)\//.test(e.archivePath)
    ).length;
    const apkCount = entries.filter((e) => e.archivePath.toLowerCase().endsWith('.apk')).length;
    return { hasContacts, hasCalls, hasCalendar, hasSms, mediaCount, apkCount };
  }, [entries]);

  return (
    <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[var(--ink-primary)]">Restore Destination</p>
        <SlidingTabs
          items={MODE_TABS}
          value={mode}
          onChange={(next) => onModeChange(next as RestoreMode)}
          ariaLabel="Restore destination mode"
        />
      </div>

      {mode === 'system' ? (
        <>
          <div className="space-y-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3 text-xs text-[var(--ink-secondary)]">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[var(--ink-primary)]">What Will Happen on Restore</p>
              <HelpTipButton topic="whatsapp_backup" compact />
            </div>
            <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed">
              {impact.hasContacts ? (
                <li>Contacts → Imported directly into your Phone Contacts app (duplicates skipped)</li>
              ) : null}
              {impact.hasCalls ? (
                <li>Call Logs → Restored into Phone Dialer call history</li>
              ) : null}
              {impact.hasCalendar ? (
                <li>Calendar → Added to your primary Calendar app</li>
              ) : null}
              {impact.mediaCount > 0 ? (
                <li>
                  {impact.mediaCount} files → Restored to exact original folders (/DCIM, /Pictures, /WhatsApp…) with original dates + Gallery sync
                </li>
              ) : null}
              {impact.apkCount > 0 ? (
                <li>{impact.apkCount} APK files → Installed via Android App Installer (or Shizuku silent)</li>
              ) : null}
            </ul>
          </div>

          {impact.hasSms ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold">Restore SMS Messages</p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  {isTier2
                    ? 'Safely adds missing messages via Shizuku.'
                    : 'Requires Advanced Mode (Shizuku) in Settings.'}
                </p>
              </div>
              <Switch.Root
                checked={restoreSms && isTier2}
                disabled={!isTier2}
                onCheckedChange={onRestoreSmsChange}
                aria-label="Restore SMS Threads via Shizuku"
                className="relative h-7 w-12 shrink-0 cursor-pointer rounded-full border border-[var(--border-strong)] transition-colors disabled:opacity-50"
                style={{ backgroundColor: restoreSms && isTier2 ? 'var(--accent)' : 'var(--bg-surface)' }}
              >
                <Switch.Thumb
                  className="block h-5 w-5 rounded-full bg-white shadow transition-transform"
                  style={{ transform: restoreSms && isTier2 ? 'translateX(22px)' : 'translateX(2px)' }}
                />
              </Switch.Root>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="text-xs font-medium text-[var(--ink-muted)]">
              If file already exists:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CONFLICT_OPTIONS.map((opt) => {
                const active = conflictPolicy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onConflictPolicyChange(opt.id)}
                    className="min-h-[44px] cursor-pointer rounded-full border px-3.5 text-xs font-semibold active:scale-[0.97]"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
          Extracts files into Internal Storage/AeroBackup/Restored/ without modifying Contacts, Call Logs, or original folders.
        </p>
      )}
    </section>
  );
}
