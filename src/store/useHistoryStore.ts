import { create } from 'zustand';
import type { BackupCategoryId } from '../bridge/types';

const HISTORY_STORAGE_KEY = 'aerobackup_history_v1';

export interface HistoryEvent {
  id: string;
  type: 'backup' | 'restore';
  archiveName: string;
  timestampMs: number;
  summary: string;
  categories?: BackupCategoryId[];
}

interface PersistedHistory {
  categoryLastBackedUp: Partial<Record<BackupCategoryId, number>>;
  events: HistoryEvent[];
}

function loadHistory(): PersistedHistory {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return { categoryLastBackedUp: {}, events: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedHistory>;
    return {
      categoryLastBackedUp: parsed.categoryLastBackedUp ?? {},
      events: Array.isArray(parsed.events) ? parsed.events.slice(0, 20) : [],
    };
  } catch {
    return { categoryLastBackedUp: {}, events: [] };
  }
}

function saveHistory(data: PersistedHistory): void {
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export interface HistoryStoreState {
  categoryLastBackedUp: Partial<Record<BackupCategoryId, number>>;
  events: HistoryEvent[];
  recordBackup: (archiveName: string, categories: BackupCategoryId[], summary: string) => void;
  recordRestore: (archiveName: string, summary: string) => void;
}

const initial = typeof window !== 'undefined' ? loadHistory() : { categoryLastBackedUp: {}, events: [] };

export const useHistoryStore = create<HistoryStoreState>((set, get) => ({
  categoryLastBackedUp: initial.categoryLastBackedUp,
  events: initial.events,

  recordBackup: (archiveName, categories, summary) => {
    const now = Date.now();
    const nextCats = { ...get().categoryLastBackedUp };
    for (const cat of categories) {
      nextCats[cat] = now;
    }
    const event: HistoryEvent = {
      id: `bkp-${now}`,
      type: 'backup',
      archiveName,
      timestampMs: now,
      summary,
      categories,
    };
    const nextEvents = [event, ...get().events].slice(0, 20);
    set({ categoryLastBackedUp: nextCats, events: nextEvents });
    saveHistory({ categoryLastBackedUp: nextCats, events: nextEvents });
  },

  recordRestore: (archiveName, summary) => {
    const now = Date.now();
    const event: HistoryEvent = {
      id: `rst-${now}`,
      type: 'restore',
      archiveName,
      timestampMs: now,
      summary,
    };
    const nextEvents = [event, ...get().events].slice(0, 20);
    set({ events: nextEvents });
    saveHistory({ categoryLastBackedUp: get().categoryLastBackedUp, events: nextEvents });
  },
}));
