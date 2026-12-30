import { toast } from 'sonner';
import { FolderPlus, X } from 'lucide-react';
import { pickCustomFolder } from '../../bridge/systemRestoreBridge';
import { useBackupStore } from '../../store/useBackupStore';

export function CustomFoldersPicker() {
  const customFolders = useBackupStore((s) => s.customFolders);
  const addCustomFolder = useBackupStore((s) => s.addCustomFolder);
  const removeCustomFolder = useBackupStore((s) => s.removeCustomFolder);

  const handlePick = async () => {
    try {
      const res = await pickCustomFolder();
      if (!res.cancelled && res.path) {
        addCustomFolder(res.path);
        toast.success(`Added folder: ${res.displayName ?? res.path}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to pick folder');
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[var(--ink-primary)]">
          Custom Folders ({customFolders.length})
        </p>
        <button
          type="button"
          onClick={() => void handlePick()}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--accent)] active:scale-[0.97]"
        >
          <FolderPlus className="h-3.5 w-3.5" strokeWidth={2} />
          <span>+ Pick Folder</span>
        </button>
      </div>

      {customFolders.length === 0 ? (
        <p className="text-xs text-[var(--ink-secondary)]">
          No extra folders added yet. Pick any folder inside Internal Storage.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {customFolders.map((folderPath) => {
            const label = folderPath.split('/').pop() || folderPath;
            return (
              <span
                key={folderPath}
                title={folderPath}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-3 pr-1 text-xs font-medium text-[var(--ink-primary)]"
              >
                <span className="max-w-[160px] truncate">{label}</span>
                <button
                  type="button"
                  onClick={() => removeCustomFolder(folderPath)}
                  aria-label={`Remove ${label}`}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:text-[var(--status-danger)]"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2.5} />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
