import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { toast } from 'sonner';
import { Archive, FileSearch, ShieldCheck, ShieldX, Trash2 } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import type { ArchiveManifest, ArchiveSummary } from '../../bridge/types';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatBytes, formatRatio, middleTruncate } from '../../lib/formatBytes';
import { useAppStore } from '../../store/useAppStore';
import { ArchiveBrowser } from './ArchiveBrowser';

const ABK1_MAGIC = [0x41, 0x42, 0x4b, 0x31];

async function hasAbk1Magic(file: File): Promise<boolean> {
  if (file.size < 4) return false;
  const bytes = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return ABK1_MAGIC.every((b, idx) => bytes[idx] === b);
}

export default function RestoreView() {
  const tierStatus = useAppStore((s) => s.tierStatus);
  const selectedArchivePath = useAppStore((s) => s.selectedArchivePath);
  const clearSelectedArchive = useAppStore((s) => s.clearSelectedArchive);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [archives, setArchives] = useState<ArchiveSummary[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [manifest, setManifest] = useState<ArchiveManifest | null>(null);
  const [verifyState, setVerifyState] = useState<'idle' | 'verifying' | 'ok' | 'corrupt'>('idle');
  const [restoring, setRestoring] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const openArchive = useCallback(async (path: string) => {
    setActivePath(path);
    setVerifyState('idle');
    setConfirmDelete(false);
    try {
      const data = await aeroBridge.inspectArchive(path);
      setManifest(data);
    } catch (err) {
      setManifest(null);
      toast.error(err instanceof Error ? err.message : 'Failed to inspect archive');
    }
  }, []);

  const refreshLocalArchives = useCallback(async () => {
    const list = await aeroBridge.listLocalArchives();
    setArchives(list);
  }, []);

  useEffect(() => {
    let mounted = true;
    void aeroBridge.listLocalArchives().then((list) => {
      if (!mounted) return;
      setArchives(list);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (selectedArchivePath) {
      void openArchive(selectedArchivePath);
      clearSelectedArchive();
    }
  }, [selectedArchivePath, openArchive, clearSelectedArchive]);

  const handleFilePick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.aerobackup')) {
      toast.error('Please select a .aerobackup archive file.');
      return;
    }
    const valid = await hasAbk1Magic(file);
    if (!valid) {
      toast.error('Invalid file header — expected ABK1 magic bytes.');
      return;
    }
    toast.success(`Validated ${file.name} (ABK1 header OK).`);
    const nativePath = `/storage/emulated/0/AeroBackup/${file.name}`;
    void openArchive(nativePath);
  };

  const handleVerify = async () => {
    if (!activePath) return;
    setVerifyState('verifying');
    try {
      const ok = await aeroBridge.verifyArchive(activePath);
      setVerifyState(ok ? 'ok' : 'corrupt');
      if (ok) {
        toast.success('BLAKE3 integrity check passed 100%.');
      } else {
        toast.error('Archive failed cryptographic verification.');
      }
    } catch (err) {
      setVerifyState('idle');
      toast.error(err instanceof Error ? err.message : 'Verification cancelled or failed');
    }
  };

  const handleOpenOtherArchive = async () => {
    if (aeroBridge.isNativeAndroid()) {
      try {
        const res = await aeroBridge.pickExternalArchive();
        if (!res.cancelled && res.filePath) {
          toast.success(`Opened ${res.fileName ?? 'archive'} (ABK1 header OK).`);
          void openArchive(res.filePath);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to open archive');
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handleDeleteArchive = async () => {
    if (!activePath) return;
    const fileName = activePath.split('/').pop() ?? activePath;
    try {
      await aeroBridge.deleteArchive(activePath);
      setActivePath(null);
      setManifest(null);
      setVerifyState('idle');
      setConfirmDelete(false);
      await refreshLocalArchives();
      toast.success(`Deleted ${fileName}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete archive');
    }
  };

  const handleRestore = async (paths: string[], silentApkInstall: boolean) => {
    if (!activePath) return;
    const restoreRoot = '/storage/emulated/0/AeroBackup/Restored';
    setRestoring(true);
    try {
      const count = await aeroBridge.extractEntries(
        activePath,
        paths,
        restoreRoot
      );
      const notes: string[] = [];
      const hasAppData = paths.some((p) => p.startsWith('android_ext/'));
      if (hasAppData && tierStatus?.activeTier === 2) {
        const restored = await aeroBridge
          .restoreAppDataFolders(restoreRoot)
          .catch(() => ({ restoredBuckets: 0 }));
        if (restored.restoredBuckets > 0) {
          notes.push(`${restored.restoredBuckets} app data buckets restored`);
        }
      }
      const apkPaths = paths
        .filter((p) => p.toLowerCase().endsWith('.apk'))
        .map((p) => `${restoreRoot}/${p}`);
      if (silentApkInstall && apkPaths.length > 0) {
        const installRes = await aeroBridge.batchInstallApksSilent(apkPaths);
        notes.push(`Installed ${installRes.installed}/${apkPaths.length} APKs via Shizuku`);
      } else if (!silentApkInstall && apkPaths.length === 1) {
        await aeroBridge.promptInstallApk(apkPaths[0]).catch(() => undefined);
      }
      if (paths.some((p) => p.toLowerCase().endsWith('contacts.vcf'))) {
        notes.push('Tap contacts.vcf in your file manager to import contacts');
      }
      const baseMsg = `Restored ${count} ${count === 1 ? 'file' : 'files'} to Internal Storage/AeroBackup/Restored/`;
      toast.success(notes.length > 0 ? `${baseMsg} · ${notes.join(' · ')}` : baseMsg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Restore cancelled or failed');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Restore & Verify</h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Select a local archive or open any .aerobackup file.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="*/*"
            onChange={(e) => void handleFilePick(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => void handleOpenOtherArchive()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 text-xs font-semibold active:scale-[0.97]"
          >
            <FileSearch className="h-4 w-4" strokeWidth={1.75} />
            <span>Open Other .aerobackup File</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {archives.map((item) => {
            const active = activePath === item.filePath;
            return (
              <button
                key={item.archiveId || item.filePath}
                type="button"
                onClick={() => void openArchive(item.filePath)}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-medium active:scale-[0.97]"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  color: active ? 'var(--accent)' : 'var(--ink-primary)',
                }}
              >
                <Archive className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span className="font-mono-tech">{middleTruncate(item.fileName, 26)}</span>
              </button>
            );
          })}
        </div>
      </section>

      {manifest ? (
        <>
          <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{manifest.deviceModel}</p>
                <p className="font-mono-tech text-xs text-[var(--ink-muted)]">
                  Tier {manifest.tierUsed} · {manifest.entryCount} entries ·{' '}
                  {formatBytes(manifest.totalOriginalBytes)} →{' '}
                  {formatBytes(manifest.totalStoredBytes)} (
                  {formatRatio(manifest.totalOriginalBytes, manifest.totalStoredBytes)})
                </p>
              </div>
              {verifyState === 'ok' ? (
                <StatusBadge tone="success" label="Verified" />
              ) : verifyState === 'corrupt' ? (
                <StatusBadge
                  tone="danger"
                  icon={<ShieldX className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />}
                  label="Corrupt"
                />
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2 text-[11px] text-[var(--ink-secondary)]">
              <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tech tabular-nums">
                Dedup saved: {formatBytes(manifest.dedupSavedBytes)}
              </span>
              <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tech tabular-nums">
                JXL saved: {formatBytes(manifest.jxlSavedBytes)}
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                disabled={verifyState === 'verifying'}
                onClick={() => void handleVerify()}
                className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold active:scale-[0.98] disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                <ShieldCheck className="h-4 w-4" strokeWidth={2} />
                <span>
                  {verifyState === 'verifying'
                    ? 'Verifying BLAKE3 Checksums…'
                    : 'Verify Integrity (BLAKE3)'}
                </span>
              </button>
              {confirmDelete ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDeleteArchive()}
                    className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-xl px-4 text-xs font-semibold text-white active:scale-[0.98]"
                    style={{ backgroundColor: 'var(--status-danger)' }}
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.98]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--status-danger)] active:scale-[0.98]"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={2} />
                  <span>Delete Archive</span>
                </button>
              )}
            </div>
          </section>

          <ArchiveBrowser
            key={activePath ?? 'none'}
            entries={manifest.entries}
            isTier2={tierStatus?.activeTier === 2}
            restoring={restoring}
            onRestoreSelected={(paths, silent) => void handleRestore(paths, silent)}
            onRestoreAll={(silent) =>
              void handleRestore(
                manifest.entries.map((e) => e.archivePath),
                silent
              )
            }
          />
        </>
      ) : null}
    </div>
  );
}
