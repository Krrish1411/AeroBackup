import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ExternalLink, RotateCcw, Search, ShieldAlert } from 'lucide-react';
import { aeroBridge } from '../../../bridge/aeroBridge';
import { restartApp, toWebViewFileUrl } from '../../../bridge/systemRestoreBridge';
import type { DeviceStorageBreakdown } from '../../../bridge/types';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { formatBytes } from '../../../lib/formatBytes';

export type AppsFilterMode = 'all' | 'user' | 'system';
type AppsSortMode = 'total' | 'data' | 'cache';

interface AppsStorageTabProps {
  breakdown?: DeviceStorageBreakdown;
  filter: AppsFilterMode;
  onFilterChange: (next: AppsFilterMode) => void;
}

const FILTER_OPTIONS: { id: AppsFilterMode; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'user', label: 'User Apps' },
  { id: 'system', label: 'System Apps' },
];

const SORT_OPTIONS: { id: AppsSortMode; label: string }[] = [
  { id: 'total', label: 'Total' },
  { id: 'data', label: 'App Data' },
  { id: 'cache', label: 'Cache' },
];

export function AppsStorageTab({
  breakdown,
  filter,
  onFilterChange,
}: AppsStorageTabProps) {
  const [sortBy, setSortBy] = useState<AppsSortMode>('total');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const filteredApps = useMemo(() => {
    const list = breakdown?.apps ?? [];
    const q = query.trim().toLowerCase();
    return list
      .filter((app) => {
        if (filter === 'user' && app.isSystem) return false;
        if (filter === 'system' && !app.isSystem) return false;
        if (!q) return true;
        return (
          app.appName.toLowerCase().includes(q) ||
          app.packageName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'data') return b.dataBytes - a.dataBytes;
        if (sortBy === 'cache') return b.cacheBytes - a.cacheBytes;
        return b.totalBytes - a.totalBytes;
      });
  }, [breakdown, filter, query, sortBy]);

  const handleGrantUsageAccess = async () => {
    setBusy(true);
    try {
      await aeroBridge.openUsageAccessSettings();
      toast.success('Enable Usage Access for AeroBackup, then return here.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to open Usage Access settings');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenAppInfo = async (packageName: string) => {
    try {
      await aeroBridge.openAppInfoSettings(packageName);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to open App Info');
    }
  };

  if (!breakdown) {
    return (
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--ink-secondary)]">
        Run a storage scan to inspect installed User &amp; System app sizes.
      </section>
    );
  }

  return (
    <div className="space-y-3">
      {!breakdown.usageStatsGranted ? (
        <section className="space-y-3 rounded-2xl border border-[var(--status-warn)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-start gap-2.5 text-xs">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warn)]" strokeWidth={2} />
            <div className="space-y-1 text-[var(--ink-secondary)]">
              <p className="leading-relaxed">
                Grant Android Usage Access to measure exact App Data &amp; Cache per app
                (matching Android Settings). Currently showing APK sizes only.
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Already enabled Restricted Settings &amp; Usage Access? Tap Restart App to apply immediately.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGrantUsageAccess()}
              className="min-h-[44px] flex-1 cursor-pointer rounded-xl px-4 text-xs font-semibold active:scale-[0.97] disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              Grant Usage Access
            </button>
            <button
              type="button"
              onClick={() => void restartApp()}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--ink-primary)] active:scale-[0.97]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Restart App to Apply</span>
            </button>
          </div>
        </section>
      ) : null}

      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">User Apps</p>
          <p className="font-mono-tech tabular-nums mt-0.5 text-sm font-semibold">
            {formatBytes(breakdown.userAppsTotalBytes)}
          </p>
          <p className="text-[11px] text-[var(--ink-secondary)]">
            {breakdown.userAppCount} apps
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">System Apps</p>
          <p className="font-mono-tech tabular-nums mt-0.5 text-sm font-semibold">
            {formatBytes(breakdown.systemAppsTotalBytes)}
          </p>
          <p className="text-[11px] text-[var(--ink-secondary)]">
            {breakdown.systemAppCount} apps
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">App Cache</p>
          <p className="font-mono-tech tabular-nums mt-0.5 text-sm font-semibold text-[var(--status-danger)]">
            {formatBytes(breakdown.totalAppCacheBytes)}
          </p>
          <p className="text-[11px] text-[var(--ink-secondary)]">via App Info</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search app name or package…"
            aria-label="Search installed apps"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] pl-9 pr-3 text-sm text-[var(--ink-primary)] outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onFilterChange(opt.id)}
                  className="min-h-[36px] cursor-pointer rounded-full border px-3 text-xs font-medium active:scale-[0.97]"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[var(--ink-muted)]">Sort:</span>
            {SORT_OPTIONS.map((opt) => {
              const active = sortBy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className="min-h-[32px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold active:scale-[0.97]"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
            APK
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--status-warn)' }} />
            App Data
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--status-danger)' }} />
            Cache
          </span>
        </div>

        {filteredApps.length === 0 ? (
          <p className="rounded-xl bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--ink-secondary)]">
            No matching apps found.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {filteredApps.map((app) => {
              const safeTotal = Math.max(app.totalBytes, 1);
              const apkPct = (app.apkBytes / safeTotal) * 100;
              const dataPct = (app.dataBytes / safeTotal) * 100;
              const cachePct = (app.cacheBytes / safeTotal) * 100;
              const iconSrc = app.iconPath ? toWebViewFileUrl(app.iconPath) : '';
              return (
                <li
                  key={app.packageName}
                  className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3"
                >
                  <div className="flex items-center gap-3">
                    {iconSrc ? (
                      <img
                        src={iconSrc}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded-xl bg-[var(--bg-surface)] object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {app.appName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-semibold leading-tight text-[var(--ink-primary)]">
                          {app.appName}
                        </p>
                        {app.isSystem ? <StatusBadge tone="neutral" label="System" /> : null}
                      </div>
                      <p className="font-mono-tech truncate text-[11px] text-[var(--ink-muted)]">
                        {app.packageName}
                      </p>
                    </div>
                    <p className="font-mono-tech tabular-nums shrink-0 text-sm font-semibold text-[var(--ink-primary)]">
                      {formatBytes(app.totalBytes)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-medium">
                      <span className="font-mono-tech tabular-nums rounded-md bg-[var(--bg-surface)] px-2 py-1 text-[var(--ink-secondary)]">
                        APK {formatBytes(app.apkBytes)}
                      </span>
                      <span className="font-mono-tech tabular-nums rounded-md bg-[var(--bg-surface)] px-2 py-1 text-[var(--status-warn)]">
                        Data {formatBytes(app.dataBytes)}
                      </span>
                      <span className="font-mono-tech tabular-nums rounded-md bg-[var(--bg-surface)] px-2 py-1 text-[var(--status-danger)]">
                        Cache {formatBytes(app.cacheBytes)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleOpenAppInfo(app.packageName)}
                      aria-label={`Open App Info for ${app.appName}`}
                      className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--ink-primary)] active:scale-[0.97]"
                    >
                      <span>App Info</span>
                      <ExternalLink className="h-3 w-3" strokeWidth={2} />
                    </button>
                  </div>

                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                    <div style={{ width: `${apkPct}%`, backgroundColor: 'var(--accent)' }} />
                    <div style={{ width: `${dataPct}%`, backgroundColor: 'var(--status-warn)' }} />
                    <div style={{ width: `${cachePct}%`, backgroundColor: 'var(--status-danger)' }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
