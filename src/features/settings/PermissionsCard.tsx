import { useState } from 'react';
import { toast } from 'sonner';
import { FolderKey, ShieldCheck } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAppStore } from '../../store/useAppStore';

export function PermissionsCard() {
  const tierStatus = useAppStore((s) => s.tierStatus);
  const refreshTierStatus = useAppStore((s) => s.refreshTierStatus);
  const [busy, setBusy] = useState(false);

  const allFilesGranted = Boolean(tierStatus?.allFilesGranted);
  const coreGranted = Boolean(
    tierStatus?.callsGranted || tierStatus?.contactsGranted || tierStatus?.calendarGranted
  );

  const handleAllFiles = async () => {
    setBusy(true);
    try {
      await aeroBridge.requestAllFilesAccess();
      await refreshTierStatus();
      toast.success('Opened All Files Access settings. Return here to refresh status.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to open settings');
    } finally {
      setBusy(false);
    }
  };

  const handleCorePerms = async () => {
    setBusy(true);
    try {
      await aeroBridge.requestPermissions();
      await refreshTierStatus();
      toast.success('Refreshed Call Logs, Contacts & Calendar permissions.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Permission request failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderKey className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
          <h2 className="text-sm font-semibold">Phone Access &amp; Permissions</h2>
          <HelpTipButton topic="access_mode" compact />
        </div>
        <StatusBadge
          tone={allFilesGranted ? 'success' : 'warn'}
          label={allFilesGranted ? 'Ready' : 'Action Needed'}
        />
      </div>

      <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3 text-xs">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[var(--ink-primary)]">All Files Access</span>
            <StatusBadge
              tone={allFilesGranted ? 'success' : 'warn'}
              label={allFilesGranted ? 'Granted' : 'Required'}
            />
          </div>
          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            Android requires turning this switch on once in Settings — returning here updates status automatically.
          </p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[var(--ink-primary)]">Call Logs, Contacts &amp; Calendar</span>
          <StatusBadge
            tone={coreGranted ? 'success' : 'neutral'}
            label={coreGranted ? 'Granted' : 'Optional'}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[var(--ink-primary)]">Calendar Events</span>
          <StatusBadge
            tone={tierStatus?.calendarGranted ? 'success' : 'neutral'}
            label={tierStatus?.calendarGranted ? 'Granted' : 'Optional'}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleAllFiles()}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold active:scale-[0.98] disabled:opacity-50"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          <FolderKey className="h-4 w-4" strokeWidth={2} />
          <span>{allFilesGranted ? 'Manage All Files Access' : 'Grant All Files Access'}</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCorePerms()}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.98] disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4" strokeWidth={2} />
          <span>{coreGranted ? 'Refresh Core Access' : 'Grant Standard Permissions'}</span>
        </button>
      </div>
    </section>
  );
}
