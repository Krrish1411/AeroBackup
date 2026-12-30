import { useMemo, useState } from 'react';
import { Calendar, FileText, Music, Phone, User, X } from 'lucide-react';
import { Drawer } from 'vaul';
import { toWebViewFileUrl } from '../bridge/systemRestoreBridge';
import { formatBytes } from '../lib/formatBytes';

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'gif']);
const VIDEO_EXTS = new Set(['mp4', 'mkv', 'mov', 'webm', '3gp']);
const AUDIO_EXTS = new Set(['m4a', 'mp3', 'wav', 'ogg', 'opus', 'aac', 'amr', 'flac']);

export interface FilePreviewSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  filePath?: string;
  sizeBytes?: number;
  mtimeMs?: number;
  mimeHint?: string;
  textContent?: string;
  loading?: boolean;
  error?: string | null;
}

function getExt(name: string, mimeHint?: string): string {
  const fromHint = mimeHint?.toLowerCase().replace(/^\./, '') ?? '';
  if (fromHint) return fromHint;
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function StructuredJsonPreview({ title, text }: { title: string; text: string }) {
  const [search, setSearch] = useState('');
  const parsed = useMemo(() => {
    try {
      const data: unknown = JSON.parse(text);
      return Array.isArray(data) ? (data as Record<string, unknown>[]) : null;
    } catch {
      return null;
    }
  }, [text]);

  if (!parsed) {
    return (
      <pre className="font-mono-tech max-h-[55vh] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-[11px] leading-relaxed text-[var(--ink-primary)]">
        {text}
      </pre>
    );
  }

  const lower = title.toLowerCase();
  const q = search.trim().toLowerCase();
  const rows = q
    ? parsed.filter((r) => JSON.stringify(r).toLowerCase().includes(q))
    : parsed;
  const visible = rows.slice(0, 100);

  return (
    <div className="space-y-2.5">
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={`Search ${parsed.length} items…`}
        className="min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-xs outline-none"
      />
      <ul className="max-h-[48vh] space-y-1.5 overflow-auto">
        {visible.map((row, idx) => {
          if (lower.includes('contacts')) {
            return (
              <li
                key={idx}
                className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-xs"
              >
                <User className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{String(row.name ?? 'Unnamed')}</p>
                  <p className="font-mono-tech truncate text-[11px] text-[var(--ink-secondary)]">
                    {String(row.phone ?? '')}
                  </p>
                </div>
              </li>
            );
          }
          if (lower.includes('call_logs')) {
            const type = Number(row.type ?? 0);
            const label = type === 2 ? 'Outgoing' : type === 3 ? 'Missed' : 'Incoming';
            return (
              <li
                key={idx}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {String(row.cachedName || row.number || 'Unknown')}
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      {label} · {Number(row.duration ?? 0)}s
                    </p>
                  </div>
                </div>
              </li>
            );
          }
          if (lower.includes('calendar')) {
            return (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-xs"
              >
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{String(row.title ?? 'Event')}</p>
                  <p className="text-[11px] text-[var(--ink-secondary)]">
                    {row.dtStart ? new Date(Number(row.dtStart)).toLocaleString() : ''}
                  </p>
                </div>
              </li>
            );
          }
          return (
            <li
              key={idx}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-xs"
            >
              <p className="truncate font-semibold">
                {String(row.label ?? row.name ?? row.address ?? row.packageName ?? `Item #${idx + 1}`)}
              </p>
              <p className="truncate text-[11px] text-[var(--ink-secondary)]">
                {String(row.body ?? row.versionName ?? row.packageName ?? '')}
              </p>
            </li>
          );
        })}
      </ul>
      {rows.length > 100 ? (
        <p className="text-center text-[11px] text-[var(--ink-muted)]">
          Showing first 100 of {rows.length} items.
        </p>
      ) : null}
    </div>
  );
}

export function FilePreviewSheet({
  open,
  onClose,
  title,
  subtitle,
  filePath,
  sizeBytes,
  mtimeMs,
  mimeHint,
  textContent,
  loading,
  error,
}: FilePreviewSheetProps) {
  const ext = getExt(filePath || title, mimeHint);
  const src = filePath ? toWebViewFileUrl(filePath) : '';
  const isImage = IMAGE_EXTS.has(ext) && Boolean(src);
  const isVideo = VIDEO_EXTS.has(ext) && Boolean(src);
  const isAudio = AUDIO_EXTS.has(ext) && Boolean(src);
  const isStructuredJson =
    Boolean(textContent) &&
    /(contacts|call_logs|calendar_events|sms_threads|app_blueprints)\.json$/i.test(title);

  return (
    <Drawer.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
        <Drawer.Content
          aria-label={`Preview ${title}`}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90vh] w-full max-w-lg flex-col gap-3 rounded-t-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 outline-none"
        >
          <div className="mx-auto h-1.5 w-10 shrink-0 rounded-full bg-[var(--border-strong)]" />
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <Drawer.Title className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                {title}
              </Drawer.Title>
              {subtitle ? (
                <Drawer.Description className="font-mono-tech truncate text-[11px] text-[var(--ink-muted)]">
                  {subtitle}
                </Drawer.Description>
              ) : (
                <Drawer.Description className="sr-only">File preview dialog</Drawer.Description>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-primary)] active:scale-[0.95]"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>

          <div className="overflow-y-auto">
            {loading ? (
              <div className="flex h-40 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-xs text-[var(--ink-secondary)]">
                Loading preview…
              </div>
            ) : error ? (
              <div className="rounded-xl border border-[var(--status-danger)] bg-[var(--bg-subtle)] p-4 text-xs text-[var(--status-danger)]">
                {error}
              </div>
            ) : isImage ? (
              <img
                src={src}
                alt={title}
                className="mx-auto max-h-[55vh] w-full rounded-xl bg-[var(--bg-subtle)] object-contain"
              />
            ) : isVideo ? (
              <video controls playsInline src={src} className="max-h-[55vh] w-full rounded-xl bg-black" />
            ) : isAudio ? (
              <div className="space-y-3 rounded-xl bg-[var(--bg-subtle)] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                  <Music className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
                  <span className="truncate">{title}</span>
                </div>
                <audio controls src={src} className="w-full" />
              </div>
            ) : isStructuredJson && textContent ? (
              <StructuredJsonPreview title={title} text={textContent} />
            ) : textContent ? (
              <pre className="font-mono-tech max-h-[55vh] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-[11px] leading-relaxed text-[var(--ink-primary)]">
                {textContent}
              </pre>
            ) : (
              <div className="flex flex-col items-center gap-2 rounded-xl bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--ink-secondary)]">
                <FileText className="h-6 w-6 text-[var(--ink-muted)]" strokeWidth={1.75} />
                <p className="font-semibold text-[var(--ink-primary)]">No inline preview for .{ext || 'file'}</p>
                <p>You can still restore or manage this file safely.</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--ink-muted)]">
            {typeof sizeBytes === 'number' && sizeBytes > 0 ? (
              <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tech tabular-nums">
                {formatBytes(sizeBytes)}
              </span>
            ) : null}
            {mtimeMs && mtimeMs > 0 ? (
              <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1">
                {new Date(mtimeMs).toLocaleDateString()}
              </span>
            ) : null}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
