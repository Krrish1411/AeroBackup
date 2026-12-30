import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import {
  ArchiveRestore,
  HardDriveUpload,
  LayoutDashboard,
  Moon,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { isNativeAndroid, setNativeStatusBarStyle } from '../bridge/aeroBridge';
import { useKeyboardInset } from '../lib/useKeyboardInset';
import { APP_NAME } from '../lib/version';
import { useAppStore, type AppTab } from '../store/useAppStore';
import { useCleanerStore } from '../store/useCleanerStore';
import { useThemeStore } from '../store/useThemeStore';
import { StatusBadge } from './ui/StatusBadge';

interface AppShellProps {
  children: ReactNode;
}

const APP_ICON_SRC = `${import.meta.env.BASE_URL}icon-192.png`;

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'backup', label: 'Backup', icon: HardDriveUpload },
  { id: 'restore', label: 'Restore', icon: ArchiveRestore },
  { id: 'cleaner', label: 'Cleaner', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings },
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
    let handle: { remove: () => Promise<void> } | null = null;
    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void syncAll();
    }).then((h) => {
      handle = h;
    });
    return () => {
      void handle?.remove();
    };
  }, [refreshTierStatus]);

  // Call StatusBar.setStyle ONLY when resolvedTheme changes (never on route navigation).
  useEffect(() => {
    void setNativeStatusBarStyle(resolvedTheme);
  }, [resolvedTheme]);

  const toggleTheme = () => {
    setMode(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  const isTier2 = tierStatus?.activeTier === 2;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] md:flex">
      {/* Desktop / wide left rail */}
      {onboardingDone ? (
        <aside className="hidden md:flex md:w-60 md:shrink-0 md:flex-col md:border-r md:border-[var(--border-subtle)] md:bg-[var(--bg-surface)] md:p-4">
          <div className="mb-6 flex items-center gap-2.5 px-2">
            <img
              src={APP_ICON_SRC}
              alt="AeroBackup"
              className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight">{APP_NAME}</p>
              <p className="text-xs text-[var(--ink-muted)]">Local-First Vault</p>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors active:scale-[0.98]"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                  }}
                >
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur-sm"
          style={{
            paddingTop: 'max(0.625rem, env(safe-area-inset-top))',
            paddingBottom: '0.625rem',
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={APP_ICON_SRC}
              alt="AeroBackup"
              className="h-8 w-8 shrink-0 rounded-lg object-cover shadow-sm md:hidden"
            />
            <h1 className="truncate text-base font-semibold tracking-tight">
              {APP_NAME}
            </h1>
            <StatusBadge
              tone={isTier2 ? 'success' : 'neutral'}
              label={isTier2 ? 'Tier 2 Shizuku' : 'Tier 1'}
            />
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] transition-all duration-150 active:scale-[0.97]"
          >
            {resolvedTheme === 'dark' ? (
              <Sun key="sun" className="icon-swap h-5 w-5" strokeWidth={1.75} />
            ) : (
              <Moon key="moon" className="icon-swap h-5 w-5" strokeWidth={1.75} />
            )}
          </button>
        </header>

        <main
          className="mx-auto w-full max-w-4xl flex-1 px-4 py-4 md:px-6 md:py-6"
          style={
            onboardingDone
              ? {
                  paddingBottom: keyboardOpen
                    ? 'calc(var(--keyboard-height, 0px) + 1.5rem)'
                    : 'calc(5.5rem + env(safe-area-inset-bottom))',
                }
              : keyboardOpen
                ? { paddingBottom: 'calc(var(--keyboard-height, 0px) + 1.5rem)' }
                : undefined
          }
        >
          {children}
        </main>

        {/* Mobile bottom navigation bar */}
        {onboardingDone && !keyboardOpen ? (
          <nav
            aria-label="Mobile navigation"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-sm md:hidden"
            style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
          >
            <div className="mx-auto flex max-w-lg items-center justify-around px-1 pt-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className="flex min-h-[48px] min-w-[44px] flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors active:scale-[0.97]"
                    style={{
                      color: active ? 'var(--accent)' : 'var(--ink-muted)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    }}
                  >
                    <Icon className="h-5 w-5 shrink-0" strokeWidth={active ? 2 : 1.75} />
                    <span className="text-[11px] font-medium leading-none">{item.label}</span>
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
