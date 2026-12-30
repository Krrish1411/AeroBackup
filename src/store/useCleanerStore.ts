import { create } from 'zustand';
import { toast } from 'sonner';
import { aeroBridge } from '../bridge/aeroBridge';
import type { DuplicateGroup, StorageScanResult } from '../bridge/types';

const SCAN_STORAGE_KEY = 'aerobackup_last_scan_v1';

interface PersistedScan {
  scanResult: StorageScanResult;
  duplicateGroups: DuplicateGroup[];
}

function loadPersistedScan(): PersistedScan | null {
  try {
    const raw = window.localStorage.getItem(SCAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedScan>;
    if (!parsed.scanResult || !Array.isArray(parsed.duplicateGroups)) return null;
    return {
      scanResult: parsed.scanResult,
      duplicateGroups: parsed.duplicateGroups,
    };
  } catch {
    return null;
  }
}

function savePersistedScan(scanResult: StorageScanResult, duplicateGroups: DuplicateGroup[]): void {
  try {
    const trimmedScan: StorageScanResult = scanResult.deviceBreakdown
      ? {
          ...scanResult,
          deviceBreakdown: {
            ...scanResult.deviceBreakdown,
            apps: scanResult.deviceBreakdown.apps.slice(0, 200),
          },
        }
      : scanResult;
    const payload: PersistedScan = {
      scanResult: trimmedScan,
      duplicateGroups: duplicateGroups.slice(0, 120),
    };
    window.localStorage.setItem(SCAN_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export interface ScanProgressState {
  percent: number;
  stage: string;
}

export interface CleanerStoreState {
  scanResult: StorageScanResult | null;
  duplicateGroups: DuplicateGroup[];
  selectedPathsForPurge: Set<string>;
  isScanning: boolean;
  scanJobId: string | null;
  scanProgress: ScanProgressState | null;
  purgeSheetOpen: boolean;
  runFullScan: () => Promise<void>;
  cancelScan: () => Promise<void>;
  syncUsageStatsGranted: (granted: boolean) => void;
  togglePath: (path: string) => void;
  selectAllDuplicatesKeepingOne: () => void;
  clearSelection: () => void;
  setPurgeSheetOpen: (open: boolean) => void;
  getSelectedBytes: () => number;
}

const initial = typeof window !== 'undefined' ? loadPersistedScan() : null;

export const useCleanerStore = create<CleanerStoreState>((set, get) => ({
  scanResult: initial?.scanResult ?? null,
  duplicateGroups: initial?.duplicateGroups ?? [],
  selectedPathsForPurge: new Set<string>(),
  isScanning: false,
  scanJobId: null,
  scanProgress: null,
  purgeSheetOpen: false,

  runFullScan: async () => {
    if (get().isScanning) return;
    const scanJobId = `scan-${Date.now()}`;
    const dupJobId = `dups-${Date.now()}`;
    set({
      isScanning: true,
      scanJobId,
      scanProgress: { percent: 15, stage: 'Scanning device storage & app sizes…' },
    });
    try {
      const scanResult = await aeroBridge.scanStorage(scanJobId);
      set({
        scanJobId: dupJobId,
        scanProgress: { percent: 75, stage: 'Detecting exact BLAKE3 file duplicates…' },
      });
      const duplicateGroups = await aeroBridge.findDuplicates(dupJobId);
      savePersistedScan(scanResult, duplicateGroups);
      set({
        scanResult,
        duplicateGroups,
        isScanning: false,
        scanJobId: null,
        scanProgress: null,
      });
      toast.success('Storage analysis complete.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Storage scan failed';
      set({ isScanning: false, scanJobId: null, scanProgress: null });
      if (/cancel/i.test(msg)) {
        toast('Storage scan cancelled.');
      } else {
        toast.error(msg);
      }
    }
  },

  cancelScan: async () => {
    const jobId = get().scanJobId;
    if (jobId) {
      await aeroBridge.cancelJob(jobId).catch(() => undefined);
    }
    set({ isScanning: false, scanJobId: null, scanProgress: null });
  },

  syncUsageStatsGranted: (granted) => {
    const current = get().scanResult;
    if (!current || current.usageStatsGranted === granted) return;
    const updated: StorageScanResult = {
      ...current,
      usageStatsGranted: granted,
      deviceBreakdown: current.deviceBreakdown
        ? { ...current.deviceBreakdown, usageStatsGranted: granted }
        : undefined,
    };
    set({ scanResult: updated });
    savePersistedScan(updated, get().duplicateGroups);
  },

  togglePath: (path) => {
    const next = new Set(get().selectedPathsForPurge);
    if (next.has(path)) {
      next.delete(path);
    } else {
      next.add(path);
    }
    set({ selectedPathsForPurge: next });
  },

  selectAllDuplicatesKeepingOne: () => {
    const next = new Set(get().selectedPathsForPurge);
    for (const group of get().duplicateGroups) {
      for (let i = 1; i < group.paths.length; i += 1) {
        next.add(group.paths[i]);
      }
    }
    set({ selectedPathsForPurge: next });
  },

  clearSelection: () => set({ selectedPathsForPurge: new Set<string>() }),

  setPurgeSheetOpen: (purgeSheetOpen) => set({ purgeSheetOpen }),

  getSelectedBytes: () => {
    const { selectedPathsForPurge, scanResult, duplicateGroups } = get();
    if (selectedPathsForPurge.size === 0) return 0;

    const sizeMap = new Map<string, number>();
    if (scanResult) {
      for (const f of scanResult.largestFiles) sizeMap.set(f.path, f.sizeBytes);
      for (const f of scanResult.oldApks) sizeMap.set(f.path, f.sizeBytes);
      for (const f of scanResult.whatsappSentFiles) sizeMap.set(f.path, f.sizeBytes);
    }
    for (const g of duplicateGroups) {
      for (const p of g.paths) sizeMap.set(p, g.sizeBytes);
    }

    let total = 0;
    for (const p of selectedPathsForPurge) {
      total += sizeMap.get(p) ?? 0;
    }
    return total;
  },
}));
