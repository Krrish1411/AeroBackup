import { create } from 'zustand';
import { aeroBridge } from '../bridge/aeroBridge';
import type { AccessTierStatus } from '../bridge/types';

export type AppTab = 'dashboard' | 'backup' | 'restore' | 'cleaner' | 'settings';
export type BackupEntryMode = 'standard' | 'factory_reset' | 'pc_transfer';

export const ONBOARDING_STORAGE_KEY = 'aerobackup_onboarding_v1';

function loadOnboardingDone(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveOnboardingDone(done: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, String(done));
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export interface AppStoreState {
  activeTab: AppTab;
  backupMode: BackupEntryMode;
  onboardingDone: boolean;
  tierStatus: AccessTierStatus | null;
  selectedArchivePath: string | null;
  setActiveTab: (tab: AppTab) => void;
  setBackupMode: (mode: BackupEntryMode) => void;
  openFactoryResetWizard: () => void;
  openPcTransfer: () => void;
  openArchiveInRestore: (archivePath: string) => void;
  clearSelectedArchive: () => void;
  completeOnboarding: () => void;
  refreshTierStatus: () => Promise<void>;
}

export const useAppStore = create<AppStoreState>((set) => ({
  activeTab: 'dashboard',
  backupMode: 'standard',
  onboardingDone: loadOnboardingDone(),
  tierStatus: null,
  selectedArchivePath: null,

  setActiveTab: (activeTab) => set({ activeTab }),

  setBackupMode: (backupMode) => set({ backupMode }),

  openFactoryResetWizard: () => set({ backupMode: 'factory_reset', activeTab: 'backup' }),

  openPcTransfer: () => set({ backupMode: 'pc_transfer', activeTab: 'backup' }),

  openArchiveInRestore: (archivePath) =>
    set({ selectedArchivePath: archivePath, activeTab: 'restore' }),

  clearSelectedArchive: () => set({ selectedArchivePath: null }),

  completeOnboarding: () => {
    saveOnboardingDone(true);
    set({ onboardingDone: true });
  },

  refreshTierStatus: async () => {
    try {
      const status = await aeroBridge.getTierStatus();
      set({ tierStatus: status });
    } catch {
      // Keep previous tier status safely if native plugin throws.
    }
  },
}));
