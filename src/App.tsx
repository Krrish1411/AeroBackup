import { Suspense, lazy } from 'react';
import { Toaster } from 'sonner';
import { AppShell } from './components/AppShell';
import { useAppStore } from './store/useAppStore';

const OnboardingFlow = lazy(() => import('./features/onboarding/OnboardingFlow'));
const DashboardView = lazy(() => import('./features/dashboard/DashboardView'));
const BackupWizardView = lazy(() => import('./features/backup/BackupWizardView'));
const RestoreView = lazy(() => import('./features/restore/RestoreView'));
const CleanerHubView = lazy(() => import('./features/cleaner/CleanerHubView'));
const SettingsView = lazy(() => import('./features/settings/SettingsView'));

function ViewSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading view">
      <div className="h-24 w-full animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
      <div className="h-36 w-full animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
    </div>
  );
}

export default function App() {
  const activeTab = useAppStore((s) => s.activeTab);
  const onboardingDone = useAppStore((s) => s.onboardingDone);

  return (
    <AppShell>
      <Toaster position="bottom-center" richColors />
      <Suspense fallback={<ViewSkeleton />}>
        {!onboardingDone ? (
          <OnboardingFlow />
        ) : activeTab === 'dashboard' ? (
          <DashboardView />
        ) : activeTab === 'backup' ? (
          <BackupWizardView />
        ) : activeTab === 'restore' ? (
          <RestoreView />
        ) : activeTab === 'cleaner' ? (
          <CleanerHubView />
        ) : (
          <SettingsView />
        )}
      </Suspense>
    </AppShell>
  );
}
