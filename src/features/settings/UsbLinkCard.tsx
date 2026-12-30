import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy, Power, Usb } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import type { UsbLinkStatus } from '../../bridge/types';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { UsbSetupGuide } from './UsbSetupGuide';

export function UsbLinkCard() {
  const [status, setStatus] = useState<UsbLinkStatus>({
    running: false,
    port: 47821,
    pin: '',
    adbCommand: 'adb forward tcp:47821 tcp:47821',
    activeTransfers: 0,
  });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void aeroBridge
      .getUsbLinkStatus()
      .then((live) => {
        if (active) setStatus(live);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const toggleLink = async () => {
    setBusy(true);
    try {
      const next = status.running
        ? await aeroBridge.stopUsbLink()
        : await aeroBridge.startUsbLink();
      setStatus(next);
      toast.success(
        next.running
          ? 'USB ADB Link started on 127.0.0.1:47821'
          : 'USB ADB Link stopped'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'USB Link toggle failed');
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(`Copied ${label}`);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      toast.error('Clipboard unavailable');
    }
  };

  const browserUrl = `http://127.0.0.1:${status.port}/`;

  return (
    <section className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Usb className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
          <h2 className="text-sm font-semibold">PC Transfer</h2>
          <HelpTipButton topic="usb_transfer" compact />
        </div>
        <StatusBadge
          tone={status.running ? 'success' : 'neutral'}
          label={status.running ? 'PC Link Ready' : 'Stopped'}
        />
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3 text-xs">
        <p className="font-semibold text-[var(--ink-primary)]">
          Method 1 · Instant USB MTP Copy
        </p>
        <p className="mt-0.5 text-[var(--ink-secondary)]">
          Plug in USB cable and copy archives directly from{' '}
          <span className="font-mono-tech text-[var(--ink-primary)]">
            Internal Storage/AeroBackup/
          </span>
          .
        </p>
      </div>

      <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[var(--ink-primary)]">
              Method 2 · High-Speed PC Link
            </p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Private USB link (zero Wi-Fi) — download archives OR stream a Direct-to-PC backup using 0 MB phone space.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleLink()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold active:scale-[0.97] disabled:opacity-50"
            style={{
              backgroundColor: status.running ? 'var(--bg-surface)' : 'var(--accent)',
              color: status.running ? 'var(--status-danger)' : 'var(--accent-ink)',
              border: status.running ? '1px solid var(--status-danger)' : 'none',
            }}
          >
            <Power className="h-4 w-4" strokeWidth={2} />
            <span>{status.running ? 'Stop' : 'Start Link'}</span>
          </button>
        </div>

        {status.running ? (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
              <span className="text-xs text-[var(--ink-secondary)]">Session PIN</span>
              <span className="font-mono-tech tabular-nums text-base font-semibold tracking-widest text-[var(--accent)]">
                {status.pin}
              </span>
            </div>

            <CopyRow
              label={status.adbCommand}
              copied={copiedKey === 'adb'}
              onCopy={() => void copyText('adb', status.adbCommand, 'ADB command')}
            />
            <CopyRow
              label={browserUrl}
              copied={copiedKey === 'url'}
              onCopy={() => void copyText('url', browserUrl, 'PC browser URL')}
            />
            <p className="text-xs text-[var(--ink-muted)]">
              Run the ADB command on your PC, open this URL in any Chromium-based browser, and enter the 6-digit Session PIN above.
            </p>
          </div>
        ) : null}
      </div>

      <UsbSetupGuide />
    </section>
  );
}

function CopyRow({
  label,
  copied,
  onCopy,
}: {
  label: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
      <code className="font-mono-tech min-w-0 flex-1 break-all text-xs text-[var(--ink-primary)]">
        {label}
      </code>
      <button
        type="button"
        onClick={onCopy}
        aria-label="Copy to clipboard"
        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[var(--bg-tonal)] text-[var(--ink-primary)] transition-all duration-150 active:scale-[0.95]"
      >
        {copied ? (
          <Check key="check" className="icon-swap h-4 w-4 text-[var(--status-success)]" strokeWidth={2.5} />
        ) : (
          <Copy key="copy" className="icon-swap h-4 w-4" strokeWidth={1.75} />
        )}
      </button>
    </div>
  );
}
