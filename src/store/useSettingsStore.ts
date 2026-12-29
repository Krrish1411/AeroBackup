import { create } from 'zustand';

export const SETTINGS_STORAGE_KEY = 'aerobackup_settings_v1';

interface PersistedSettings {
  defaultCompressionLevel?: unknown;
  defaultLosslessJxl?: unknown;
  checkUpdatesOnLaunch?: unknown;
}

export interface SettingsStoreState {
  defaultCompressionLevel: 1 | 6 | 12;
  defaultLosslessJxl: boolean;
  checkUpdatesOnLaunch: boolean;
  setDefaultCompressionLevel: (level: 1 | 6 | 12) => void;
  setDefaultLosslessJxl: (enabled: boolean) => void;
  setCheckUpdatesOnLaunch: (enabled: boolean) => void;
}

function loadSettings(): {
  defaultCompressionLevel: 1 | 6 | 12;
  defaultLosslessJxl: boolean;
  checkUpdatesOnLaunch: boolean;
} {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {
        defaultCompressionLevel: 6,
        defaultLosslessJxl: true,
        checkUpdatesOnLaunch: true,
      };
    }
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        defaultCompressionLevel: 6,
        defaultLosslessJxl: true,
        checkUpdatesOnLaunch: true,
      };
    }
    const parsed = JSON.parse(raw) as PersistedSettings;
    const lvl = parsed.defaultCompressionLevel;
    return {
      defaultCompressionLevel: lvl === 1 || lvl === 12 ? lvl : 6,
      defaultLosslessJxl:
        typeof parsed.defaultLosslessJxl === 'boolean'
          ? parsed.defaultLosslessJxl
          : true,
      checkUpdatesOnLaunch:
        typeof parsed.checkUpdatesOnLaunch === 'boolean'
          ? parsed.checkUpdatesOnLaunch
          : true,
    };
  } catch {
    return {
      defaultCompressionLevel: 6,
      defaultLosslessJxl: true,
      checkUpdatesOnLaunch: true,
    };
  }
}

function saveSettings(state: {
  defaultCompressionLevel: 1 | 6 | 12;
  defaultLosslessJxl: boolean;
  checkUpdatesOnLaunch: boolean;
}): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage errors safely.
  }
}

const initial = loadSettings();

export const useSettingsStore = create<SettingsStoreState>((set, get) => ({
  ...initial,

  setDefaultCompressionLevel: (defaultCompressionLevel) => {
    const next = {
      defaultCompressionLevel,
      defaultLosslessJxl: get().defaultLosslessJxl,
      checkUpdatesOnLaunch: get().checkUpdatesOnLaunch,
    };
    saveSettings(next);
    set({ defaultCompressionLevel });
  },

  setDefaultLosslessJxl: (defaultLosslessJxl) => {
    const next = {
      defaultCompressionLevel: get().defaultCompressionLevel,
      defaultLosslessJxl,
      checkUpdatesOnLaunch: get().checkUpdatesOnLaunch,
    };
    saveSettings(next);
    set({ defaultLosslessJxl });
  },

  setCheckUpdatesOnLaunch: (checkUpdatesOnLaunch) => {
    const next = {
      defaultCompressionLevel: get().defaultCompressionLevel,
      defaultLosslessJxl: get().defaultLosslessJxl,
      checkUpdatesOnLaunch,
    };
    saveSettings(next);
    set({ checkUpdatesOnLaunch });
  },
}));
