import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy, Power, Wifi } from 'lucide-react';
import { aeroBridge } from '../../bridge/aeroBridge';
import type { PcLinkMode, UsbLinkStatus } from '../../bridge/types';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { SlidingTabs } from '../../components/ui/SlidingTabs';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { encodeQrMatrix, qrMatrixToSvgPath } from '../../lib/qrSvg';
import { UsbLinkCard } from './UsbLinkCard';

const TRANSFER_TABS = [
  { id: 'wifi', label: 'Wi-Fi QR Link' },
  { id: 'usb', label: 'USB Cable' },
] as const;

export function TransferHubCard() {
  const [tab, setTab] = useState<PcLinkMode>('wifi');
  const [status, setStatus] = useState<UsbLinkStatus>({
    running: false,
    mode: 'usb',
    host: '127.0.0.1',
    url: '',
    port: 47821,
    pin: '',
    adbCommand: 'adb forward tcp:47821 tcp:47821',
    activeTransfers: 0,
  });
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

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

  const wifiActive = status.running && status.mode === 'wifi' && Boolean(status.url);
  const usbActive = status.running && status.mode !== 'wifi';
  const wifiUrl = wifiActive ? (status.url as string) : '';

  const qr = useMemo(() => {
    if (!wifiUrl) return null;
    try {
      return qrMatrixToSvgPath(encodeQrMatrix(wifiUrl), 4);
    } catch {
      return null;
    }
  }, [wifiUrl]);

  const startWifi = async () => {
    setBusy(true);
    try {
      const next = await aeroBridge.startUsbLink('wifi');
      setStatus(next);
      toast.success('Wi-Fi Link ready! Scan the QR code or open the link on your PC.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Connect to Wi-Fi or turn on Personal Hotspot first.');
    } finally {
      setBusy(false);
    }
  };

  const stopLink = async () => {
    setBusy(true);
    try {
      const next = await aeroBridge.stopUsbLink();
      setStatus(next);
      toast.success('PC Link stopped.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not stop PC Link.');
    } finally {
      setBusy(false);
    }
  };

  const copyUrl = async () => {
    if (!wifiUrl) return;
    try {
      await navigator.clipboard.writeText(wifiUrl);
      setCopied(true);
      toast.success('Copied Wi-Fi Link URL.');
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Clipboard unavailable.');
    }
  };

  return (
    <section className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wifi className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
          <h2 className="text-sm font-semibold">Transfer to PC</h2>
          <HelpTipButton topic="usb_transfer" compact />
        </div>
        <StatusBadge
          tone={wifiActive ? 'success' : usbActive ? 'accent' : 'neutral'}
          label={wifiActive ? 'Wi-Fi Link Ready' : usbActive ? 'USB Link Active' : 'Stopped'}
        />
      </div>

      <SlidingTabs
        items={TRANSFER_TABS}
        value={tab}
        onChange={setTab}
        ariaLabel="PC transfer mode"
      />

      {tab === 'wifi' ? (
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            Connect your phone and PC to the same Wi-Fi (or turn on your phone&apos;s Personal
            Hotspot), then tap Start Wi-Fi Link. No cable or ADB needed.
          </p>

          {wifiActive ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void stopLink()}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[var(--status-danger)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--status-danger)] active:scale-[0.98] disabled:opacity-50"
            >
              <Power className="h-4 w-4" strokeWidth={2} />
              <span>Stop Wi-Fi Link</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void startWifi()}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold active:scale-[0.98] disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Wifi className="h-4 w-4" strokeWidth={2} />
              <span>{usbActive ? 'Switch to Wi-Fi Link' : 'Start Wi-Fi Link'}</span>
            </button>
          )}

          {wifiActive ? (
            <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-4">
              {qr ? (
                <div className="mx-auto w-fit rounded-2xl bg-white p-4 shadow-sm">
                  <svg
                    viewBox={qr.viewBox}
                    className="h-44 w-44"
                    role="img"
                    aria-label="Wi-Fi transfer QR code"
                  >
                    <path d={qr.path} fill="#000000" />
                  </svg>
                </div>
              ) : null}

              <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">
                  6-Digit Session PIN
                </span>
                <span className="font-mono-tech tabular-nums text-lg font-semibold tracking-widest text-[var(--accent)]">
                  {status.pin}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
                <code className="font-mono-tech min-w-0 flex-1 break-all text-xs text-[var(--ink-primary)]">
                  {wifiUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void copyUrl()}
                  aria-label="Copy Wi-Fi Link URL"
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[var(--bg-tonal)] text-[var(--ink-primary)] active:scale-[0.95]"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-[var(--status-success)]" strokeWidth={2.5} />
                  ) : (
                    <Copy className="h-4 w-4" strokeWidth={1.75} />
                  )}
                </button>
              </div>

              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                Open this link in any Chromium-based browser on your PC and enter the 6-digit
                PIN to download backups or stream Direct-to-PC.
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        <UsbLinkCard />
      )}
    </section>
  );
}
