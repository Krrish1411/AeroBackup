import { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';

export function UsbSetupGuide() {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.99]"
      >
        <span className="inline-flex items-center gap-2">
          <HelpCircle className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2} />
          <span>How it works &amp; Beginner USB/ADB Setup Guide</span>
        </span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-[var(--ink-secondary)] transition-transform duration-200"
          style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
          strokeWidth={2}
        />
      </button>

      <div className="aero-accordion" data-open={open}>
        <div>
          <div className="space-y-3 border-t border-[var(--border-subtle)] px-3 pb-3.5 pt-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
            <div className="space-y-1">
              <p className="font-semibold text-[var(--ink-primary)]">
                Method 1 (Normal USB Cable)
              </p>
              <p>
                Copy already-saved{' '}
                <code className="font-mono-tech text-[var(--ink-primary)]">.aerobackup</code>{' '}
                files from{' '}
                <code className="font-mono-tech text-[var(--ink-primary)]">
                  Internal Storage/AeroBackup/
                </code>{' '}
                just like photos.
              </p>
            </div>

            <div className="space-y-1">
              <p className="font-semibold text-[var(--ink-primary)]">
                Method 2 (Fast USB Link + Direct-to-PC Zero-Space Backup)
              </p>
              <p>
                Connects phone and PC privately over USB (zero Wi-Fi). Download existing archives
                OR stream a <strong className="text-[var(--ink-primary)]">live backup straight to your PC using 0 MB of phone storage</strong>.
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold text-[var(--ink-primary)]">
                3-Step First-Time Setup (No coding needed)
              </p>
              <ol className="list-decimal space-y-1.5 pl-4">
                <li>
                  <strong className="text-[var(--ink-primary)]">On Phone:</strong> Settings → About Phone → tap{' '}
                  <strong className="text-[var(--ink-primary)]">Build Number</strong> 7 times → open{' '}
                  <strong className="text-[var(--ink-primary)]">Developer Options</strong> → turn ON{' '}
                  <strong className="text-[var(--ink-primary)]">USB Debugging</strong>.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">On PC:</strong> Download Google&apos;s free{' '}
                  <strong className="text-[var(--ink-primary)]">Android Platform Tools (ADB)</strong>, plug in your USB cable, and tap{' '}
                  <strong className="text-[var(--ink-primary)]">Allow</strong> on the phone popup.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Connect:</strong> Tap{' '}
                  <strong className="text-[var(--ink-primary)]">Start Link</strong> above, copy &amp; run the{' '}
                  <code className="font-mono-tech text-[var(--ink-primary)]">adb forward</code>{' '}
                  command in your PC terminal, then open the copied URL in any Chromium-based browser and enter the 6-digit PIN.
                </li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
