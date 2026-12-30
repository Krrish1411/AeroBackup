import { create } from 'zustand';
import { toast } from 'sonner';
import { aeroBridge } from '../bridge/aeroBridge';
import { useHistoryStore } from './useHistoryStore';
import { useSettingsStore } from './useSettingsStore';
import type {
  ArchiveSummary,
  BackupCategoryId,
  JobProgressEvent,
} from '../bridge/types';

function defaultArchiveName(): string {
  const date = new Date().toISOString().slice(0, 10);
  return `AeroBackup_${date}.aerobackup`;
}

export const RESCUE_PRESET: BackupCategoryId[] = [
  'calls',
  'contacts',
  'photos',
  'docs',
];

export const ALL_TIER1_CATEGORIES: BackupCategoryId[] = [
  'calls',
  'contacts',
  'calendar',
  'photos',
  'videos',
  'recordings',
  'whatsapp',
  'docs',
  'downloads',
  'apks',
  'app_blueprint',
];

export interface BackupStoreState {
  selectedCategories: BackupCategoryId[];
  customFolders: string[];
  compressionLevel: 1 | 6 | 12;
  enableLosslessJxl: boolean;
  archiveName: string;
  jobProgress: JobProgressEvent | null;
  lastArchive: ArchiveSummary | null;
  isRunning: boolean;
  sheetOpen: boolean;
  errorMessage: string | null;
  toggleCategory: (id: BackupCategoryId) => void;
  setCategories: (ids: BackupCategoryId[]) => void;
  addCustomFolder: (path: string) => void;
  removeCustomFolder: (path: string) => void;
  setCompressionLevel: (level: 1 | 6 | 12) => void;
  setEnableLosslessJxl: (enabled: boolean) => void;
  setArchiveName: (name: string) => void;
  setSheetOpen: (open: boolean) => void;
  startBackup: (passphrase?: string, incrementalBasePath?: string) => Promise<void>;
  cancelActiveBackup: () => Promise<void>;
}

export const useBackupStore = create<BackupStoreState>((set, get) => ({
  selectedCategories: [...RESCUE_PRESET],
  customFolders: [],
  compressionLevel: useSettingsStore.getState().defaultCompressionLevel,
  enableLosslessJxl: useSettingsStore.getState().defaultLosslessJxl,
  archiveName: defaultArchiveName(),
  jobProgress: null,
  lastArchive: null,
  isRunning: false,
  sheetOpen: false,
  errorMessage: null,

  toggleCategory: (id) => {
    const current = get().selectedCategories;
    const next = current.includes(id)
      ? current.filter((c) => c !== id)
      : [...current, id];
    set({ selectedCategories: next });
  },

  setCategories: (selectedCategories) => set({ selectedCategories }),
  addCustomFolder: (path) => {
    const clean = path.trim();
    if (!clean) return;
    const { customFolders, selectedCategories } = get();
    const nextFolders = customFolders.includes(clean)
      ? customFolders
      : [...customFolders, clean];
    const nextCats: BackupCategoryId[] = selectedCategories.includes('custom_folders')
      ? selectedCategories
      : [...selectedCategories, 'custom_folders'];
    set({ customFolders: nextFolders, selectedCategories: nextCats });
  },
  removeCustomFolder: (path) => {
    const nextFolders = get().customFolders.filter((p) => p !== path);
    set({ customFolders: nextFolders });
  },
  setCompressionLevel: (compressionLevel) => set({ compressionLevel }),
  setEnableLosslessJxl: (enableLosslessJxl) => set({ enableLosslessJxl }),
  setArchiveName: (archiveName) => set({ archiveName }),
  setSheetOpen: (sheetOpen) => set({ sheetOpen }),

  startBackup: async (passphrase?: string, incrementalBasePath?: string) => {
    const {
      selectedCategories,
      customFolders,
      compressionLevel,
      enableLosslessJxl,
      archiveName,
    } = get();
    if (selectedCategories.length === 0) {
      toast.error('Select at least one category to back up.');
      return;
    }
    const trimmed = archiveName.trim();
    const safeName = trimmed.endsWith('.aerobackup')
      ? trimmed
      : `${trimmed}.aerobackup`;

    set({
      isRunning: true,
      sheetOpen: true,
      errorMessage: null,
      lastArchive: null,
      jobProgress: {
        jobId: 'pending',
        stage: 'preparing',
        currentItem: 'Staging selected categories…',
        processedBytes: 0,
        totalBytes: 0,
        storedBytes: 0,
        speedBytesPerSec: 0,
        percent: 0,
        done: false,
      },
    });

    try {
      const summary = await aeroBridge.startBackup(
        {
          categories: selectedCategories,
          customFolders,
          compressionLevel,
          enableLosslessJxl,
          outputFileName: safeName,
          passphrase: passphrase?.trim() ? passphrase.trim() : undefined,
          baseArchivePath: incrementalBasePath?.trim() || undefined,
          basePassphrase: incrementalBasePath?.trim() && passphrase?.trim() ? passphrase.trim() : undefined,
        },
        (event) => set({ jobProgress: event })
      );
      set({
        isRunning: false,
        lastArchive: summary,
        jobProgress: {
          jobId: summary.archiveId,
          stage: 'complete',
          currentItem: summary.fileName,
          processedBytes: summary.totalOriginalBytes,
          totalBytes: summary.totalOriginalBytes,
          storedBytes: summary.totalStoredBytes,
          speedBytesPerSec: 0,
          percent: 100,
          done: true,
        },
      });
      useHistoryStore
        .getState()
        .recordBackup(
          summary.fileName,
          selectedCategories,
          `${selectedCategories.length} categories · ${summary.entryCount} entries`
        );
      toast.success('Backup archive saved! Tap Verify Now to run a full integrity check.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backup failed';
      const cancelled = msg.toLowerCase().includes('cancel');
      set({
        isRunning: false,
        errorMessage: cancelled ? null : msg,
        jobProgress: get().jobProgress
          ? {
              ...(get().jobProgress as JobProgressEvent),
              stage: cancelled ? 'cancelled' : 'error',
              done: true,
              error: cancelled ? undefined : msg,
            }
          : null,
      });
      if (cancelled) {
        toast('Backup cancelled cleanly.');
      } else {
        toast.error(msg);
      }
    }
  },

  cancelActiveBackup: async () => {
    const jobId = get().jobProgress?.jobId;
    if (jobId && jobId !== 'pending') {
      await aeroBridge.cancelJob(jobId).catch(() => undefined);
    }
    set({ isRunning: false });
  },
}));

useSettingsStore.subscribe((state) => {
  if (!useBackupStore.getState().isRunning) {
    useBackupStore.setState({
      compressionLevel: state.defaultCompressionLevel,
      enableLosslessJxl: state.defaultLosslessJxl,
    });
  }
});
