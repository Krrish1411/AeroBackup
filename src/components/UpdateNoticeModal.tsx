import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Info,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  dismissNotice,
  skipVersionCode,
  type RemoteNotice,
  type RemoteVersionInfo,
} from '../lib/updateChecker';
import { APP_VERSION } from '../lib/version';
import { StatusBadge } from './ui/StatusBadge';

interface UpdateNoticeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  updateInfo: RemoteVersionInfo | null;
  notice: RemoteNotice | null;
}

export function UpdateNoticeModal({
  open,
  onOpenChange,
  updateInfo,
  notice,
}: UpdateNoticeModalProps) {
  const isUpdate = Boolean(updateInfo);

  const handleDismiss = () => {
    if (updateInfo) {
      skipVersionCode(updateInfo.versionCode);
    } else if (notice) {
      dismissNotice(notice.id);
    }
    onOpenChange(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[96%] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)] outline-none">
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {isUpdate ? (
                  <StatusBadge tone="accent" label={`Update v${updateInfo?.version}`} />
                ) : (
                  <StatusBadge
                    tone={
                      notice?.severity === 'critical'
                        ? 'danger'
                        : notice?.severity === 'warn'
                          ? 'warn'
                          : 'accent'
                    }
                    icon={
                      notice?.severity === 'critical' ? (
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                      ) : notice?.severity === 'warn' ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                      ) : (
                        <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                      )
                    }
                    label="Notice"
                  />
                )}
              </div>
              <Dialog.Title className="text-base font-semibold">
                {isUpdate ? 'New AeroBackup Release Available' : notice?.title}
              </Dialog.Title>
              <Dialog.Description className="compact-modal-subtitle text-xs text-[var(--ink-secondary)]">
                {isUpdate
                  ? `Installed v${APP_VERSION} → Available v${updateInfo?.version}`
                  : 'Announcement from AeroBackup'}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close dialog"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </Dialog.Close>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {isUpdate && updateInfo?.changelog.length ? (
              <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {updateInfo.changelog.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            ) : !isUpdate && notice ? (
              <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                {notice.message}
              </p>
            ) : null}
          </div>

          <div className="flex gap-2 border-t border-[var(--border-subtle)] px-5 py-3">
            <button
              type="button"
              onClick={handleDismiss}
              className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold active:scale-[0.98]"
            >
              {isUpdate ? 'Later' : 'Dismiss'}
            </button>
            {isUpdate && updateInfo?.apkUrl ? (
              <a
                href={updateInfo.apkUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold active:scale-[0.98]"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                <Download className="h-4 w-4" strokeWidth={2} />
                <span>Download APK</span>
              </a>
            ) : notice?.actionUrl ? (
              <a
                href={notice.actionUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold active:scale-[0.98]"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                <span>{notice.actionLabel ?? 'Learn More'}</span>
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} />
              </a>
            ) : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
