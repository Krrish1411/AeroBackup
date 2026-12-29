import type { ReactNode } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: BottomSheetProps) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px]" />
        <Drawer.Content
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[96%] w-full max-w-lg flex-col rounded-t-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)] outline-none"
          style={{
            transitionTimingFunction: 'var(--ease-sheet)',
          }}
        >
          <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-[var(--border-strong)]" />

          <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 pb-3 pt-3">
            <div className="min-w-0">
              <Drawer.Title className="text-base font-semibold leading-snug text-[var(--ink-primary)]">
                {title}
              </Drawer.Title>
              {description ? (
                <Drawer.Description className="compact-modal-subtitle mt-0.5 text-sm text-[var(--ink-secondary)]">
                  {description}
                </Drawer.Description>
              ) : null}
            </div>

            <Drawer.Close
              aria-label="Close sheet"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] active:scale-[0.97]"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </Drawer.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

          {footer ? (
            <div className="shrink-0 border-t border-[var(--border-subtle)] px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {footer}
            </div>
          ) : (
            <div className="h-[env(safe-area-inset-bottom)] shrink-0" />
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
