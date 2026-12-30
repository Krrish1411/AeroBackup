import {
  Download,
  ExternalLink,
  HardDrive,
  Lock,
  Moon,
  Play,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { HelpTipButton } from '../../components/ui/HelpTipButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import type { HelpTopicId } from '../../lib/helpGlossary';
import { APP_NAME, APP_VERSION, GITHUB_REPO } from '../../lib/version';
import { useThemeStore } from '../../store/useThemeStore';
import { CompressionDemo } from './CompressionDemo';

interface WelcomePageProps {
  onEnterPreview: () => void;
}

const VALUE_CARDS: {
  icon: typeof HardDrive;
  title: string;
  body: string;
  topic: HelpTopicId;
}[] = [
  {
    icon: HardDrive,
    title: 'Ready for Phone Format',
    body: 'Guided backup of photos, WhatsApp, contacts, and apps before you wipe your device.',
    topic: 'off_phone_copy',
  },
  {
    icon: Lock,
    title: 'Private by Design',
    body: 'Your backup stays on your phone or your own PC — never uploaded to Google Drive or any server.',
    topic: 'offline_vault',
  },
  {
    icon: Sparkles,
    title: 'Original Quality, Less Space',
    body: 'Smart lossless packing saves storage without blurring a single photo or video.',
    topic: 'lossless_compression',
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
            <img
              src={`${import.meta.env.BASE_URL}icon-192.png`}
              alt="AeroBackup"
              className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm"
            />
            <span className="text-base font-semibold tracking-tight">{APP_NAME}</span>
            <StatusBadge tone="accent" label={`v${APP_VERSION}`} />
          </div>

          <button
            type="button"
            onClick={() => setMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle theme"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-tonal)] text-[var(--ink-primary)] active:scale-[0.96]"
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
        <section className="space-y-5 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center md:p-10">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <StatusBadge tone="success" label="100% Offline" />
            <StatusBadge tone="accent" label="Bank-Grade Lock" />
            <StatusBadge tone="neutral" label="Original Quality Kept" />
          </div>

          <h1
            className="mx-auto max-w-3xl font-semibold tracking-tight"
            style={{ fontSize: 'clamp(1.75rem, 5vw, 3rem)', lineHeight: 1.15 }}
          >
            Format or switch your Android phone without losing a single memory.
          </h1>
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)] md:text-base">
            Back up your photos, WhatsApp media, contacts, call logs, and apps into one
            private encrypted file — 100% offline, with zero cloud fees.
          </p>

          <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={onEnterPreview}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-sm font-semibold active:scale-[0.97] sm:w-auto"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Play className="h-4 w-4" strokeWidth={2} />
              <span>Open AeroBackup</span>
            </button>

            <a
              href={apkUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-tonal)] px-6 text-sm font-semibold text-[var(--ink-primary)] active:scale-[0.97] sm:w-auto"
            >
              <Download className="h-4 w-4" strokeWidth={2} />
              <span>Download Android APK</span>
            </a>

            <a
              href={`https://github.com/${GITHUB_REPO}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 text-sm font-medium text-[var(--ink-secondary)] active:scale-[0.97] sm:w-auto"
            >
              <span>GitHub</span>
              <ExternalLink className="h-4 w-4" strokeWidth={2} />
            </a>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {VALUE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="flex flex-col gap-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <HelpTipButton topic={card.topic} compact />
                </div>
                <h2 className="text-sm font-semibold text-[var(--ink-primary)]">{card.title}</h2>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">{card.body}</p>
              </div>
            );
          })}
        </section>

        <CompressionDemo />

        <footer className="flex flex-col items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--ink-muted)] sm:flex-row">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[var(--status-success)]" strokeWidth={2} />
            <span>{APP_NAME} v{APP_VERSION} · Zero tracking, works offline</span>
          </span>
          <a
            href={`https://github.com/${GITHUB_REPO}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center hover:text-[var(--ink-primary)] hover:underline"
          >
            {GITHUB_REPO}
          </a>
        </footer>
      </main>
    </div>
  );
}
