import { create } from 'zustand';
import { toast } from 'sonner';
import { aeroBridge } from '../bridge/aeroBridge';
import type { DuplicateGroup, StorageScanResult } from '../bridge/types';

export interface CleanerStoreState {
  scanResult: StorageScanResult | null;
  duplicateGroups: DuplicateGroup[];
  selectedPathsForPurge: Set<string>;
  isScanning: boolean;
  purgeSheetOpen: boolean;
  runFullScan: () => Promise<void>;
  togglePath: (path: string) => void;
  selectAllDuplicatesKeepingOne: () => void;
  clearSelection: () => void;
  setPurgeSheetOpen: (open: boolean) => void;
  getSelectedBytes: () => number;
}

export const useCleanerStore = create<CleanerStoreState>((set, get) => ({
  scanResult: null,
  duplicateGroups: [],
  selectedPathsForPurge: new Set<string>(),
  isScanning: false,
  purgeSheetOpen: false,

  runFullScan: async () => {
    if (get().isScanning) return;
    set({ isScanning: true });
    try {
      const scanResult = await aeroBridge.scanStorage();
      const duplicateGroups = await aeroBridge.findDuplicates();
      set({ scanResult, duplicateGroups, isScanning: false });
      toast.success('Storage analysis complete.');
    } catch (err) {
      set({ isScanning: false });
      toast.error(err instanceof Error ? err.message : 'Storage scan failed');
    }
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
      // Keep the first copy; mark every extra exact copy for safe purge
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
