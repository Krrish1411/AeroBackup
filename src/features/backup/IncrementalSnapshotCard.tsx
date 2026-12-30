import { useEffect, useState } from 'react';
import * as Switch from '@radix-ui/react-switch';
import { History } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import type { ArchiveSummary } from '../../bridge/types';
import { HelpTipButton } from '../../components/ui/HelpTipButton';

interface IncrementalSnapshotCardProps {
  enabled: boolean;
  onToggle: (next: boolean) => void;
  baseArchivePath: string;
  onBaseArchiveChange: (path: string) => void;
}

export function IncrementalSnapshotCard({
  enabled,
  onToggle,
  baseArchivePath,
  onBaseArchiveChange,
}: IncrementalSnapshotCardProps) {
  const [archives, setArchives] = useState<ArchiveSummary[]>([]);

  useEffect(() => {
    let mounted = true;
    aeroBridge
      .listLocalArchives()
      .then((list) => {
        if (!mounted) return;
        const sorted = [...list].sort((a, b) => b.createdUnixMs - a.createdUnixMs);
        setArchives(sorted);
        if (!baseArchivePath && sorted.length > 0) {
          onBaseArchiveChange(sorted[0].filePath);
        }
      })
      .catch(() => {
        if (mounted) setArchives([]);
      });
    return () => {
      mounted = false;
    };
  }, [baseArchivePath, onBaseArchiveChange]);

  if (archives.length === 0) return null;

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
      <div className="flex min-h-[48px] items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <History className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2} />
              <p className="text-xs font-semibold text-[var(--ink-primary)]">
                Quick Update (Changed Files Only)
              </p>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Skips unchanged photos &amp; files already inside your latest backup for much faster daily snapshots.
            </p>
          </div>
          <HelpTipButton topic="smart_dedupe" compact />
        </div>
        <Switch.Root
          checked={enabled}
          onCheckedChange={onToggle}
          aria-label="Enable quick update incremental backup"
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
        <div className="space-y-1.5 pt-1">
          <label
            htmlFor="incremental-base-select"
            className="text-xs font-medium text-[var(--ink-secondary)]"
          >
            Compare against previous backup
          </label>
          <select
            id="incremental-base-select"
            value={baseArchivePath}
            onChange={(e) => onBaseArchiveChange(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--ink-primary)] outline-none"
          >
            {archives.map((a) => (
              <option key={a.filePath} value={a.filePath}>
                {a.fileName} ({a.entryCount} items)
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </div>
  );
}
