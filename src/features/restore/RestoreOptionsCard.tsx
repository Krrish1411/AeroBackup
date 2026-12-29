import type { RestoreConflictPolicy, RestoreMode } from '../../bridge/types';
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
  mode: RestoreMode;
  onModeChange: (next: RestoreMode) => void;
  conflictPolicy: RestoreConflictPolicy;
  onConflictPolicyChange: (next: RestoreConflictPolicy) => void;
}

export function RestoreOptionsCard({
  mode,
  onModeChange,
  conflictPolicy,
  onConflictPolicyChange,
}: RestoreOptionsCardProps) {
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

      <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
        {mode === 'system'
          ? 'Restores Contacts → Contacts app, Call History → Phone Dialer, Calendar → Calendar app, and Photos/Videos/Files → exact original folders with original dates & Gallery sync.'
          : 'Extracts files into Internal Storage/AeroBackup/Restored/ without modifying Contacts, Call Logs, or original folders.'}
      </p>

      {mode === 'system' ? (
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
                  className="min-h-[34px] cursor-pointer rounded-full border px-3 text-xs font-semibold active:scale-[0.97]"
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
      ) : null}
    </section>
  );
}
