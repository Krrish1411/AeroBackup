import { useState } from 'react';
import { Toaster, toast } from 'sonner';
import { Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import {
  useThemeStore,
  type AccentPreset,
} from './store/useThemeStore';
import { BottomSheet } from './components/ui/BottomSheet';
import { HoldConfirmButton } from './components/ui/HoldConfirmButton';
import { KpiNumber } from './components/ui/KpiNumber';
import { SlidingTabs } from './components/ui/SlidingTabs';
import { StatusBadge } from './components/ui/StatusBadge';
import { APP_NAME, APP_VERSION } from './lib/version';

const ACCENT_OPTIONS: { id: AccentPreset; label: string }[] = [
  { id: 'teal', label: 'Teal' },
  { id: 'cobalt', label: 'Cobalt' },
  { id: 'emerald', label: 'Emerald' },
  { id: 'amber', label: 'Amber' },
  { id: 'slate', label: 'Slate' },
];

const PREVIEW_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'savings', label: 'Savings' },
  { id: 'safety', label: 'Safety' },
] as const;

type PreviewTabId = (typeof PREVIEW_TABS)[number]['id'];

export default function App() {
  const mode = useThemeStore((s) => s.mode);
  const accent = useThemeStore((s) => s.accent);
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const setMode = useThemeStore((s) => s.setMode);
  const setAccent = useThemeStore((s) => s.setAccent);

  const [tab, setTab] = useState<PreviewTabId>('overview');
  const [sheetOpen, setSheetOpen] = useState(false);

  const kpiValue = tab === 'overview' ? 14.6 : tab === 'savings' ? 38.4 : 100.0;
  const kpiSuffix = tab === 'overview' ? 'GB' : '%';

  const toggleTheme = () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    setMode(next);
    toast.success(`Switched to ${next} mode`);
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 py-6 text-[var(--ink-primary)]">
      <Toaster position="bottom-center" richColors />

      <main className="mx-auto w-full max-w-md space-y-4">
        <header className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight">
              {APP_NAME}
            </h1>
            <p className="font-mono-tech text-xs text-[var(--ink-muted)]">
              v{APP_VERSION} · Wave 0 Preview
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] active:scale-[0.97]"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-5 w-5" strokeWidth={1.75} />
            ) : (
              <Moon className="h-5 w-5" strokeWidth={1.75} />
            )}
          </button>
        </header>

        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="success" label="Verified" />
            <StatusBadge tone="accent" label={`Mode: ${mode}`} />
            <StatusBadge tone="warn" label="Shizuku Off" />
          </div>

          <SlidingTabs
            items={PREVIEW_TABS}
            value={tab}
            onChange={setTab}
            ariaLabel="Wave 0 preview sections"
            triggerKey={accent}
          />

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
            <p className="text-xs font-medium text-[var(--ink-secondary)]">
              {tab === 'overview'
                ? 'Archive Payload'
                : tab === 'savings'
                  ? 'Lossless Reduction'
                  : 'Checksum Integrity'}
            </p>
            <KpiNumber value={kpiValue} suffix={kpiSuffix} />
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Accent Presets
          </h2>
          <div className="flex flex-wrap gap-2">
            {ACCENT_OPTIONS.map((opt) => {
              const active = opt.id === accent;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccent(opt.id)}
                  className="min-h-[44px] cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors active:scale-[0.97]"
                  style={{
                    backgroundColor: active
                      ? 'var(--accent)'
                      : 'var(--bg-subtle)',
                    borderColor: active
                      ? 'var(--accent)'
                      : 'var(--border-subtle)',
                    color: active ? 'var(--accent-ink)' : 'var(--ink-primary)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-ink)',
            }}
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={2} />
            <span>Open Bottom Sheet</span>
          </button>

          <HoldConfirmButton
            label="Hold to Confirm Test"
            holdingLabel="Keep holding to confirm…"
            icon={<Trash2 className="h-4 w-4" strokeWidth={2} />}
            onConfirm={() => toast.success('Hold-to-Confirm triggered safely')}
          />
        </section>
      </main>

      <BottomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Wave 0 Sheet Check"
        description="Single scroll container with max-h-[96%] and safe-area padding."
        footer={
          <button
            type="button"
            onClick={() => {
              setSheetOpen(false);
              toast('Sheet closed');
            }}
            className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-sm font-medium text-[var(--ink-primary)] active:scale-[0.98]"
          >
            Done
          </button>
        }
      >
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          All semantic tokens, Latin-only fonts, and approved UI primitives are
          wired cleanly and ready for Wave 1 (Rust Core Engine).
        </p>
      </BottomSheet>
    </div>
  );
}
