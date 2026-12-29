import {
  Cpu,
  Download,
  ExternalLink,
  Moon,
  Play,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Usb,
  Zap,
} from 'lucide-react';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { APP_NAME, APP_VERSION, GITHUB_REPO } from '../../lib/version';
import { useThemeStore } from '../../store/useThemeStore';
import { CompressionDemo } from './CompressionDemo';

interface WelcomePageProps {
  onEnterPreview: () => void;
}

const FEATURES = [
  {
    icon: Cpu,
    title: 'Rust Streaming Core',
    body: 'FastCDC + BLAKE3 deduplication with <= 35 MB peak RAM using 64 KB buffers.',
  },
  {
    icon: Zap,
    title: '3-Tier Non-Root + Shizuku',
    body: 'Tier 1 covers media, SMS, calls, contacts, and APKs. Add Shizuku for Android/data.',
  },
  {
    icon: Sparkles,
    title: 'Verify-Then-Purge Cleaner',
    body: 'Archive selected files, verify BLAKE3 integrity, then Hold-to-Confirm reclaim GBs.',
  },
  {
    icon: Usb,
    title: 'PC USB ADB Link',
    body: 'Copy via USB MTP or stream at full cable speed over PIN-gated 127.0.0.1 loopback.',
  },
  {
    icon: ShieldCheck,
    title: '100% Zero Telemetry',
    body: 'No cloud SDKs, no analytics, no accounts. Optional static GitHub Pages update check.',
  },
];

export default function WelcomePage({ onEnterPreview }: WelcomePageProps) {
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const setMode = useThemeStore((s) => s.setMode);

  const apkUrl = `https://github.com/${GITHUB_REPO}/releases/latest/download/AeroBackup-arm64-v8a.apk`;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Shield className="h-5 w-5" strokeWidth={2} />
            </div>
            <span className="text-base font-semibold tracking-tight">{APP_NAME}</span>
            <StatusBadge tone="accent" label={`v${APP_VERSION}`} />
          </div>

          <button
            type="button"
            onClick={() => setMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle theme"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] active:scale-[0.97]"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-5 w-5" strokeWidth={1.75} />
            ) : (
              <Moon className="h-5 w-5" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 md:py-14">
        <section className="space-y-5 text-center">
          <div className="flex justify-center">
            <StatusBadge tone="success" label="Open Source · Zero Telemetry · Strictly Lossless" />
          </div>
          <h1
            className="mx-auto max-w-3xl font-semibold tracking-tight"
            style={{ fontSize: 'clamp(1.875rem, 5vw, 3.25rem)', lineHeight: 1.12 }}
          >
            Lossless A-to-Z Android Backup. Powered by Rust.
          </h1>
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)] md:text-base">
            Single portable <code className="font-mono-tech">.aerobackup</code> archive
            combining FastCDC deduplication, Zstd compression, byte-exact Lossless JPEG XL,
            and a cryptographic Verify-Then-Purge storage cleaner.
          </p>

          <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
            <a
              href={apkUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold active:scale-[0.97] sm:w-auto"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Download className="h-4 w-4" strokeWidth={2} />
              <span>Download Android Beta APK</span>
            </a>

            <button
              type="button"
              onClick={onEnterPreview}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 text-sm font-semibold active:scale-[0.97] sm:w-auto"
            >
              <Play className="h-4 w-4" strokeWidth={2} />
              <span>Try Web Preview</span>
            </button>

            <a
              href={`https://github.com/${GITHUB_REPO}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 text-sm font-medium active:scale-[0.97] sm:w-auto"
            >
              <span>GitHub</span>
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} />
            </a>
          </div>
        </section>

        <CompressionDemo />

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
              >
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <h3 className="text-sm font-semibold">{f.title}</h3>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">{f.body}</p>
              </div>
            );
          })}
        </section>

        <footer className="flex flex-col items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--ink-muted)] sm:flex-row">
          <span>
            {APP_NAME} v{APP_VERSION} · Built for Android (arm64-v8a)
          </span>
          <div className="flex items-center gap-4">
            <a
              href={`https://github.com/${GITHUB_REPO}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--ink-primary)] hover:underline"
            >
              {GITHUB_REPO}
            </a>
            <a
              href="https://krrish1411.github.io/AeroBackup/"
              className="hover:text-[var(--ink-primary)] hover:underline"
            >
              krrish1411.github.io
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
