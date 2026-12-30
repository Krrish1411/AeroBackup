import { useMemo } from 'react';
import { ShieldCheck } from 'lucide-react';
import type {
  ArchiveManifest,
  RestoreConflictPolicy,
  RestoreMode,
} from '../../bridge/types';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatBytes } from '../../lib/formatBytes';

interface PreRestoreDryRunCardProps {
  manifest: ArchiveManifest;
  selectedEntryIds: string[];
  restoreMode: RestoreMode;
  conflictPolicy: RestoreConflictPolicy;
  restoreSms: boolean;
  hasTier2: boolean;
}

export function PreRestoreDryRunCard({
  manifest,
  selectedEntryIds,
  restoreMode,
  conflictPolicy,
  restoreSms,
  hasTier2,
}: PreRestoreDryRunCardProps) {
  const summary = useMemo(() => {
    const filter = selectedEntryIds.length > 0 ? new Set(selectedEntryIds) : null;
    const targets = filter
      ? manifest.entries.filter((e) => filter.has(e.archivePath))
      : manifest.entries;

    let mediaCount = 0;
    let mediaBytes = 0;
    let apkCount = 0;
    const phoneItems: string[] = [];

    for (const e of targets) {
      if (e.archivePath === 'meta/contacts.json') phoneItems.push('Contacts');
      else if (e.archivePath === 'meta/call_logs.json') phoneItems.push('Call History');
      else if (e.archivePath === 'meta/calendar_events.json') phoneItems.push('Calendar');
      else if (e.archivePath === 'meta/sms_threads.json' && restoreSms && hasTier2) {
        phoneItems.push('SMS');
      } else if (e.archivePath.toLowerCase().endsWith('.apk')) {
        apkCount += 1;
      } else {
        mediaCount += 1;
        mediaBytes += e.originalSize;
      }
    }

    return { mediaCount, mediaBytes, apkCount, phoneItems, totalCount: targets.length };
  }, [manifest.entries, selectedEntryIds, restoreSms, hasTier2]);

  const conflictLabel =
    conflictPolicy === 'overwrite'
      ? 'Replaces matching files on phone'
      : conflictPolicy === 'rename'
        ? 'Keeps both copies (renames duplicates)'
        : 'Safe: Keeps existing files on phone';

  const destLabel =
    restoreMode === 'system'
      ? 'Original Phone Folders'
      : 'Preview Folder Only (AeroBackup/Restored)';

  return (
    <section className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
          <h3 className="text-sm font-semibold">Restore Preview (Dry Run)</h3>
        </div>
        <StatusBadge
          tone={conflictPolicy === 'overwrite' ? 'warn' : 'success'}
          label={conflictLabel}
        />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-2xl bg-[var(--bg-tonal)] p-3 text-xs">
          <p className="text-[var(--ink-muted)]">Media &amp; Files</p>
          <p className="mt-0.5 font-semibold text-[var(--ink-primary)]">
            {summary.mediaCount} files · {formatBytes(summary.mediaBytes)}
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--bg-tonal)] p-3 text-xs">
          <p className="text-[var(--ink-muted)]">Phone Data</p>
          <p className="mt-0.5 font-semibold text-[var(--ink-primary)]">
            {summary.phoneItems.length > 0 ? summary.phoneItems.join(', ') : 'None in selection'}
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--bg-tonal)] p-3 text-xs">
          <p className="text-[var(--ink-muted)]">Apps Queue</p>
          <p className="mt-0.5 font-semibold text-[var(--ink-primary)]">
            {summary.apkCount > 0 ? `${summary.apkCount} app installers` : 'No apps'}
          </p>
        </div>
      </div>

      <p className="text-xs text-[var(--ink-secondary)]">
        Destination: <span className="font-semibold text-[var(--ink-primary)]">{destLabel}</span>
      </p>
    </section>
  );
}
