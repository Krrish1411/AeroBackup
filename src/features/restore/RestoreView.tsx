import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { toast } from 'sonner';
import { Archive } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import {
  isInvalidPassphraseError,
  isPassphraseRequiredError,
  normalizeCryptoError,
} from '../../bridge/cryptoBridge';
import type {
  ArchiveManifest,
  ArchiveSummary,
  JobProgressEvent,
  RestoreConflictPolicy,
  RestoreMode,
} from '../../bridge/types';
import { middleTruncate } from '../../lib/formatBytes';
import { useAppStore } from '../../store/useAppStore';
import { useHistoryStore } from '../../store/useHistoryStore';
import { ArchiveBrowser } from './ArchiveBrowser';
import { ArchiveSummaryCard } from './ArchiveSummaryCard';
import { FormattedPhoneBanner } from './FormattedPhoneBanner';
import { PreRestoreDryRunCard } from './PreRestoreDryRunCard';
import { executeRestoreJob } from './restoreActions';
import { RestoreOptionsCard } from './RestoreOptionsCard';
import { PassphrasePromptSheet, RestoreProgressSheet } from './RestoreProgressSheet';
import {
  RestoreVerificationReceipt,
  type RestoreReceipt,
} from './RestoreVerificationReceipt';
import { WhatsAppRestoreGuideSheet } from './WhatsAppRestoreGuideSheet';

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
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('system');
  const [conflictPolicy, setConflictPolicy] = useState<RestoreConflictPolicy>('skip');
  const [restoreSms, setRestoreSms] = useState(true);
  const [receipt, setReceipt] = useState<RestoreReceipt | null>(null);
  const [archivePassphrase, setArchivePassphrase] = useState<string | undefined>(undefined);
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptError, setPromptError] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState<JobProgressEvent | null>(null);
  const [waGuideOpen, setWaGuideOpen] = useState(false);

  const openArchive = useCallback(async (path: string, pw?: string) => {
    setActivePath(path);
    setVerifyState('idle');
    setConfirmDelete(false);
    try {
      const data = await aeroBridge.inspectArchive(path, pw);
      setArchivePassphrase(pw);
      setPromptOpen(false);
      setPromptError(null);
      setManifest(data);
    } catch (err) {
      if (isPassphraseRequiredError(err) || isInvalidPassphraseError(err)) {
        setManifest(null);
        setPromptError(isInvalidPassphraseError(err) ? normalizeCryptoError(err) : null);
        setPromptOpen(true);
        return;
      }
      setManifest(null);
      toast.error(normalizeCryptoError(err));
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
      toast.error('This file is not a valid AeroBackup archive.');
      return;
    }
    toast.success(`Loaded ${file.name} (valid AeroBackup file).`);
    const nativePath = `/storage/emulated/0/AeroBackup/${file.name}`;
    void openArchive(nativePath);
  };

  const handleVerify = async () => {
    if (!activePath) return;
    setVerifyState('verifying');
    setJobProgress(null);
    try {
      const ok = await aeroBridge.verifyArchive(activePath, setJobProgress, archivePassphrase);
      setVerifyState(ok ? 'ok' : 'corrupt');
      toast[ok ? 'success' : 'error'](
        ok ? 'Backup health check passed 100%.' : 'Backup file failed health check.'
      );
    } catch (err) {
      setVerifyState('idle');
      toast.error(normalizeCryptoError(err));
    } finally {
      setJobProgress(null);
    }
  };

  const handleOpenOtherArchive = async () => {
    if (aeroBridge.isNativeAndroid()) {
      try {
        const res = await aeroBridge.pickExternalArchive();
        if (!res.cancelled && res.filePath) {
          toast.success(`Opened ${res.fileName ?? 'backup file'} (valid AeroBackup file).`);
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
    setRestoring(true);
    setJobProgress(null);
    try {
      const res = await executeRestoreJob({
        activePath,
        paths,
        manifest,
        restoreMode,
        conflictPolicy,
        silentApkInstall,
        isTier2: tierStatus?.activeTier === 2,
        restoreSms,
        passphrase: archivePassphrase,
        onProgress: setJobProgress,
      });
      setReceipt(res);
      useHistoryStore.getState().recordRestore(res.archiveName, res.summaryText);
      toast.success(res.summaryText);
    } catch (err) {
      toast.error(normalizeCryptoError(err));
    } finally {
      setRestoring(false);
      setJobProgress(null);
    }
  };

  return (
    <div className="space-y-4">
      {receipt ? (
        <RestoreVerificationReceipt receipt={receipt} onDismiss={() => setReceipt(null)} />
      ) : null}

      <FormattedPhoneBanner
        onImport={() => void handleOpenOtherArchive()}
        onOpenWhatsAppGuide={() => setWaGuideOpen(true)}
      />

      <section className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Restore &amp; Verify</h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Select a local backup file or import one from your device.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="*/*"
            onChange={(e) => void handleFilePick(e)}
            className="hidden"
          />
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
          <ArchiveSummaryCard
            manifest={manifest}
            verifyState={verifyState}
            confirmDelete={confirmDelete}
            onVerify={() => void handleVerify()}
            onRequestDelete={() => setConfirmDelete(true)}
            onConfirmDelete={() => void handleDeleteArchive()}
            onCancelDelete={() => setConfirmDelete(false)}
          />

          <RestoreOptionsCard
            entries={manifest.entries}
            mode={restoreMode}
            onModeChange={setRestoreMode}
            conflictPolicy={conflictPolicy}
            onConflictPolicyChange={setConflictPolicy}
            restoreSms={restoreSms}
            onRestoreSmsChange={setRestoreSms}
            isTier2={tierStatus?.activeTier === 2}
          />

          <PreRestoreDryRunCard
            manifest={manifest}
            selectedEntryIds={[]}
            restoreMode={restoreMode}
            conflictPolicy={conflictPolicy}
            restoreSms={restoreSms}
            hasTier2={tierStatus?.activeTier === 2}
          />

          <ArchiveBrowser
            key={activePath ?? 'none'}
            archivePath={activePath ?? ''}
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

      <RestoreProgressSheet
        open={verifyState === 'verifying' || restoring}
        title={verifyState === 'verifying' ? 'Checking Backup Health' : 'Restoring Files'}
        progress={jobProgress}
        onCancel={() => {
          setVerifyState('idle');
          setRestoring(false);
        }}
      />

      <WhatsAppRestoreGuideSheet open={waGuideOpen} onOpenChange={setWaGuideOpen} />

      <PassphrasePromptSheet
        open={promptOpen}
        error={promptError}
        onSubmit={(pw) => {
          if (activePath) void openArchive(activePath, pw);
        }}
        onClose={() => {
          setPromptOpen(false);
          setPromptError(null);
        }}
      />
    </div>
  );
}
