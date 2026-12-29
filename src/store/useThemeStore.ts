import { create } from 'zustand';

export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentPreset = 'teal' | 'cobalt' | 'emerald' | 'amber' | 'slate';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'aerobackup_theme_v1';

const VALID_MODES = new Set<ThemeMode>(['light', 'dark', 'system']);
const VALID_ACCENTS = new Set<AccentPreset>([
  'teal',
  'cobalt',
  'emerald',
  'amber',
  'slate',
]);

interface PersistedTheme {
  mode?: unknown;
  accent?: unknown;
}

function readSystemTheme(): ResolvedTheme {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return 'light';
}

function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === 'system' ? readSystemTheme() : mode;
}

function loadPersistedTheme(): { mode: ThemeMode; accent: AccentPreset } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { mode: 'light', accent: 'teal' };
    }
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) {
      return { mode: 'light', accent: 'teal' };
    }
    const parsed = JSON.parse(raw) as PersistedTheme;
    const mode = VALID_MODES.has(parsed.mode as ThemeMode)
      ? (parsed.mode as ThemeMode)
      : 'light';
    const accent = VALID_ACCENTS.has(parsed.accent as AccentPreset)
      ? (parsed.accent as AccentPreset)
      : 'teal';
    return { mode, accent };
  } catch {
    return { mode: 'light', accent: 'teal' };
  }
}

function savePersistedTheme(mode: ThemeMode, accent: AccentPreset): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        THEME_STORAGE_KEY,
        JSON.stringify({ mode, accent })
      );
    }
  } catch {
    // Ignore storage quota or private-mode errors safely.
  }
}

function syncDom(resolvedTheme: ResolvedTheme, accent: AccentPreset): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  root.classList.toggle('dark', resolvedTheme === 'dark');
  root.setAttribute('data-accent', accent);
}

export interface ThemeStoreState {
  mode: ThemeMode;
  accent: AccentPreset;
  resolvedTheme: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentPreset) => void;
  applyThemeToDom: () => void;
}

const initial = loadPersistedTheme();
const initialResolved = resolveTheme(initial.mode);

export const useThemeStore = create<ThemeStoreState>((set, get) => ({
  mode: initial.mode,
  accent: initial.accent,
  resolvedTheme: initialResolved,

  setMode: (mode) => {
    const resolvedTheme = resolveTheme(mode);
    const { accent } = get();
    savePersistedTheme(mode, accent);
    syncDom(resolvedTheme, accent);
    set({ mode, resolvedTheme });
  },

  setAccent: (accent) => {
    const { mode, resolvedTheme } = get();
    savePersistedTheme(mode, accent);
    syncDom(resolvedTheme, accent);
    set({ accent });
  },

  applyThemeToDom: () => {
    const { mode, accent } = get();
    const resolvedTheme = resolveTheme(mode);
    syncDom(resolvedTheme, accent);
    if (get().resolvedTheme !== resolvedTheme) {
      set({ resolvedTheme });
    }
  },
}));

let mediaCleanup: (() => void) | null = null;

export function initThemeSync(): () => void {
  useThemeStore.getState().applyThemeToDom();

  if (mediaCleanup) {
    mediaCleanup();
    mediaCleanup = null;
  }

  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (useThemeStore.getState().mode === 'system') {
        useThemeStore.getState().applyThemeToDom();
      }
    };
    mq.addEventListener('change', handleChange);
    mediaCleanup = () => mq.removeEventListener('change', handleChange);
    return mediaCleanup;
  }

  return () => {};
}
