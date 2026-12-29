import { Suspense, lazy, useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { aeroBridge } from './bridge/aeroBridge';
import { AppShell } from './components/AppShell';
import { UpdateNoticeModal } from './components/UpdateNoticeModal';
import {
  fetchRemoteVersion,
  getSkippedVersionCode,
  hasNewerVersion,
  isNoticeDismissed,
  type RemoteNotice,
  type RemoteVersionInfo,
} from './lib/updateChecker';
import { useAppStore } from './store/useAppStore';
import { useSettingsStore } from './store/useSettingsStore';

const WelcomePage = lazy(() => import('./features/welcome/WelcomePage'));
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
  const isNative = aeroBridge.isNativeAndroid();
  const [webPreviewEntered, setWebPreviewEntered] = useState(false);

  const activeTab = useAppStore((s) => s.activeTab);
  const onboardingDone = useAppStore((s) => s.onboardingDone);
  const checkUpdatesOnLaunch = useSettingsStore((s) => s.checkUpdatesOnLaunch);

  const [modalOpen, setModalOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<RemoteVersionInfo | null>(null);
  const [notice, setNotice] = useState<RemoteNotice | null>(null);

  useEffect(() => {
    if (!checkUpdatesOnLaunch || (!isNative && !webPreviewEntered)) return;
    let active = true;
    void fetchRemoteVersion().then((remote) => {
      if (!active || !remote) return;
      if (hasNewerVersion(remote) && remote.versionCode > getSkippedVersionCode()) {
        setUpdateInfo(remote);
        setNotice(null);
        setModalOpen(true);
      } else if (remote.notice?.enabled && !isNoticeDismissed(remote.notice.id)) {
        setUpdateInfo(null);
        setNotice(remote.notice);
        setModalOpen(true);
      }
    });
    return () => {
      active = false;
    };
  }, [checkUpdatesOnLaunch, isNative, webPreviewEntered]);

  if (!isNative && !webPreviewEntered) {
    return (
      <Suspense fallback={<ViewSkeleton />}>
        <WelcomePage onEnterPreview={() => setWebPreviewEntered(true)} />
      </Suspense>
    );
  }

  return (
    <AppShell>
      <Toaster position="bottom-center" richColors />
      <UpdateNoticeModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        updateInfo={updateInfo}
        notice={notice}
      />
      <Suspense fallback={<ViewSkeleton />}>
        <div key={onboardingDone ? activeTab : 'onboarding'} className="view-enter">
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
        </div>
      </Suspense>
    </AppShell>
  );
}
