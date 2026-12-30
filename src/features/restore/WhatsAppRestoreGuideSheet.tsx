import { BottomSheet } from '../../components/ui/BottomSheet';

interface WhatsAppRestoreGuideSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const STEPS = [
  {
    title: 'Step 1 — Restore AeroBackup First',
    body: 'Before opening WhatsApp, finish restoring your backup here so your Android/media/com.whatsapp folder is back on your phone.',
  },
  {
    title: 'Step 2 — Install WhatsApp',
    body: 'Install WhatsApp from the Play Store or your backed-up APK — do not skip storage permissions.',
  },
  {
    title: 'Step 3 — Verify Your Phone Number',
    body: 'Enter the exact same phone number used when you created the backup.',
  },
  {
    title: 'Step 4 — Tap Restore Local Backup',
    body: "When WhatsApp says 'Backup found', tap Restore (skip Google Drive if asked) to bring back your chats and media.",
  },
];

export function WhatsAppRestoreGuideSheet({
  open,
  onOpenChange,
}: WhatsAppRestoreGuideSheetProps) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="WhatsApp Local Restore Guide"
      description="Follow these 4 steps in exact order after formatting your phone."
      footer={
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="min-h-[48px] w-full cursor-pointer rounded-2xl text-sm font-semibold active:scale-[0.98]"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          Got it
        </button>
      }
    >
      <div className="space-y-2.5">
        {STEPS.map((step) => (
          <div key={step.title} className="space-y-1 rounded-2xl bg-[var(--bg-tonal)] p-3.5">
            <p className="text-sm font-semibold text-[var(--ink-primary)]">{step.title}</p>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">{step.body}</p>
          </div>
        ))}
      </div>
    </BottomSheet>
  );
}
