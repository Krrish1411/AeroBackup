import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Haptics } from '@capacitor/haptics';
import {
  ArchiveRestore,
  HardDriveUpload,
  Moon,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { isNativeAndroid, setNativeStatusBarStyle } from '../bridge/aeroBridge';
import { useKeyboardInset } from '../lib/useKeyboardInset';
import { APP_NAME } from '../lib/version';
import { useAppStore, type AppTab } from '../store/useAppStore';
import { useCleanerStore } from '../store/useCleanerStore';
import { useThemeStore } from '../store/useThemeStore';

interface AppShellProps {
  children: ReactNode;
}

const APP_ICON_SRC = `${import.meta.env.BASE_URL}icon-192.png`;

const PRIMARY_NAV_ITEMS: { id: AppTab; label: string; icon: typeof ShieldCheck }[] = [
  { id: 'dashboard', label: 'Home', icon: ShieldCheck },
  { id: 'backup', label: 'Back Up', icon: HardDriveUpload },
  { id: 'restore', label: 'Restore', icon: ArchiveRestore },
  { id: 'cleaner', label: 'Clean', icon: Sparkles },
];

export function AppShell({ children }: AppShellProps) {
  const activeTab = useAppStore((s) => s.activeTab);
  const onboardingDone = useAppStore((s) => s.onboardingDone);
  const tierStatus = useAppStore((s) => s.tierStatus);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const refreshTierStatus = useAppStore((s) => s.refreshTierStatus);

  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const setMode = useThemeStore((s) => s.setMode);
  const { keyboardOpen } = useKeyboardInset();

  useEffect(() => {
    const syncAll = async () => {
      await refreshTierStatus();
      const usageGranted = useAppStore.getState().tierStatus?.usageStatsGranted;
      if (typeof usageGranted === 'boolean') {
        useCleanerStore.getState().syncUsageStatsGranted(usageGranted);
      }
    };
    void syncAll();
    if (!isNativeAndroid()) return;
    let stateHandle: { remove: () => Promise<void> } | null = null;
    let backHandle: { remove: () => Promise<void> } | null = null;
    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void syncAll();
    }).then((h) => {
      stateHandle = h;
    });
    void CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      const state = useAppStore.getState();
      if (state.onboardingDone && state.activeTab !== 'dashboard') {
        state.setActiveTab('dashboard');
      } else if (!canGoBack) {
        void CapacitorApp.exitApp();
      }
    }).then((h) => {
      backHandle = h;
    });
    return () => {
      void stateHandle?.remove();
      void backHandle?.remove();
    };
  }, [refreshTierStatus]);

  useEffect(() => {
    void setNativeStatusBarStyle(resolvedTheme);
  }, [resolvedTheme]);

  const handleSelectTab = (tab: AppTab) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    if (isNativeAndroid()) {
      try {
        void Haptics.selectionChanged();
      } catch {
        // Ignore haptics errors on unsupported devices.
      }
    }
  };

  const toggleTheme = () => setMode(resolvedTheme === 'dark' ? 'light' : 'dark');
  const isAdvanced = tierStatus?.activeTier === 2;
  const settingsActive = activeTab === 'settings';

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] md:flex">
      {onboardingDone ? (
        <aside className="hidden md:flex md:w-60 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-[var(--border-subtle)] md:bg-[var(--bg-surface)] md:p-4">
          <div>
            <div className="mb-6 flex items-center gap-2.5 px-2">
              <img src={APP_ICON_SRC} alt="AeroBackup" className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight">{APP_NAME}</p>
                <p className="text-xs text-[var(--ink-muted)]">Offline Phone Vault</p>
              </div>
            </div>
            <nav aria-label="Primary navigation" className="flex flex-col gap-1">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleSelectTab(item.id)}
                    className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-2xl px-3.5 text-sm font-medium transition-colors active:scale-[0.98]"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                    }}
                  >
                    <Icon className="h-5 w-5 shrink-0" strokeWidth={active ? 2.2 : 1.75} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <button
            type="button"
            aria-current={settingsActive ? 'page' : undefined}
            onClick={() => handleSelectTab('settings')}
            className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-2xl px-3.5 text-sm font-medium transition-colors active:scale-[0.98]"
            style={{
              backgroundColor: settingsActive ? 'var(--accent-soft)' : 'transparent',
              color: settingsActive ? 'var(--accent)' : 'var(--ink-secondary)',
            }}
          >
            <Settings className="h-5 w-5 shrink-0" strokeWidth={settingsActive ? 2.2 : 1.75} />
            <span>Settings</span>
          </button>
        </aside>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur-sm"
          style={{
            paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
            paddingBottom: '0.5rem',
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <img src={APP_ICON_SRC} alt="AeroBackup" className="h-8 w-8 shrink-0 rounded-lg object-cover shadow-sm md:hidden" />
            <h1 className="truncate text-base font-semibold tracking-tight">{APP_NAME}</h1>
            <button
              type="button"
              onClick={() => handleSelectTab('settings')}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-full px-3 text-xs font-semibold active:scale-[0.97]"
              style={{
                backgroundColor: isAdvanced ? 'var(--bg-success-soft)' : 'var(--bg-tonal)',
                color: isAdvanced ? 'var(--status-success)' : 'var(--ink-secondary)',
              }}
            >
              {isAdvanced ? 'Shizuku Active' : 'Standard'}
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-tonal)] text-[var(--ink-primary)] transition-colors active:scale-[0.96]"
            >
              {resolvedTheme === 'dark' ? (
                <Sun key="sun" className="icon-swap h-5 w-5" strokeWidth={1.75} />
              ) : (
                <Moon key="moon" className="icon-swap h-5 w-5" strokeWidth={1.75} />
              )}
            </button>
            {onboardingDone ? (
              <button
                type="button"
                onClick={() => handleSelectTab('settings')}
                aria-label="Open Settings"
                aria-current={settingsActive ? 'page' : undefined}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-colors active:scale-[0.96] md:hidden"
                style={{
                  backgroundColor: settingsActive ? 'var(--accent-soft)' : 'var(--bg-tonal)',
                  color: settingsActive ? 'var(--accent)' : 'var(--ink-primary)',
                }}
              >
                <Settings className="h-5 w-5" strokeWidth={settingsActive ? 2.2 : 1.75} />
              </button>
            ) : null}
          </div>
        </header>

        <main
          className="mx-auto w-full max-w-4xl flex-1 px-4 py-4 md:px-6 md:py-6"
          style={
            onboardingDone
              ? {
                  paddingBottom: keyboardOpen
                    ? 'calc(var(--keyboard-height, 0px) + 1.5rem)'
                    : 'calc(5.75rem + env(safe-area-inset-bottom))',
                }
              : keyboardOpen
                ? { paddingBottom: 'calc(var(--keyboard-height, 0px) + 1.5rem)' }
                : undefined
          }
        >
          {children}
        </main>

        {onboardingDone && !keyboardOpen ? (
          <nav
            aria-label="Mobile navigation"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-sm md:hidden"
            style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
          >
            <div className="mx-auto grid max-w-lg grid-cols-4 px-2 pt-1.5">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleSelectTab(item.id)}
                    className="flex min-h-[52px] min-w-[48px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl transition-colors active:scale-[0.96]"
                    style={{ color: active ? 'var(--accent)' : 'var(--ink-secondary)' }}
                  >
                    <span
                      className="flex h-8 w-14 items-center justify-center rounded-full transition-colors"
                      style={{ backgroundColor: active ? 'var(--accent-soft)' : 'transparent' }}
                    >
                      <Icon className="h-5 w-5 shrink-0" strokeWidth={active ? 2.2 : 1.75} />
                    </span>
                    <span className="text-xs font-medium leading-none">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        ) : null}
      </div>
    </div>
  );
}
