import { useState } from 'react';
import { Check, Eye, Folder, MessageSquare, Package, Scale } from 'lucide-react';
import type { FileItem, StorageScanResult } from '../../../bridge/types';
import { FilePreviewSheet } from '../../../components/FilePreviewSheet';
import { formatBytes, middleTruncate } from '../../../lib/formatBytes';
import { useCleanerStore } from '../../../store/useCleanerStore';

type JunkFilter = 'large' | 'messenger' | 'apks' | 'empty';

const FILTERS: { id: JunkFilter; label: string; icon: typeof Scale }[] = [
  { id: 'large', label: 'Large Files', icon: Scale },
  { id: 'messenger', label: 'WhatsApp & Telegram', icon: MessageSquare },
  { id: 'apks', label: 'Old APKs', icon: Package },
  { id: 'empty', label: 'Empty Folders', icon: Folder },
];

interface SmartJunkTabProps {
  scanResult: StorageScanResult;
}

function SelectableFileRow({
  item,
  checked,
  onToggle,
  onPreview,
}: {
  item: FileItem;
  checked: boolean;
  onToggle: () => void;
  onPreview: () => void;
}) {
  return (
    <li className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2">
      <button
        type="button"
        onClick={onToggle}
        className="flex min-h-[40px] min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
      >
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
          style={{
            backgroundColor: checked ? 'var(--accent)' : 'var(--bg-surface)',
            borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
            color: 'var(--accent-ink)',
          }}
        >
          {checked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-[var(--ink-primary)]">{item.name}</p>
          <p
            title={item.path}
            className="font-mono-tech break-all text-[11px] text-[var(--ink-muted)] sm:truncate sm:break-normal"
          >
            {middleTruncate(item.path, 38)}
          </p>
        </div>
        <span className="font-mono-tech tabular-nums shrink-0 text-xs font-semibold text-[var(--ink-secondary)]">
          {formatBytes(item.sizeBytes)}
        </span>
      </button>
      <button
        type="button"
        onClick={onPreview}
        aria-label={`Preview ${item.name}`}
        className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--accent)] active:scale-[0.95]"
      >
        <Eye className="h-4 w-4" strokeWidth={2} />
      </button>
    </li>
  );
}

export function SmartJunkTab({ scanResult }: SmartJunkTabProps) {
  const [filter, setFilter] = useState<JunkFilter>('large');
  const [previewItem, setPreviewItem] = useState<FileItem | null>(null);
  const selected = useCleanerStore((s) => s.selectedPathsForPurge);
  const togglePath = useCleanerStore((s) => s.togglePath);

  const telegramItems = scanResult.largestFiles.filter((f) =>
    f.path.toLowerCase().includes('telegram')
  );

  return (
    <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => {
          const Icon = item.icon;
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium active:scale-[0.97]"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {filter === 'large' ? (
        scanResult.largestFiles.length === 0 ? (
          <p className="rounded-xl bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--ink-secondary)]">
            No large files found.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {scanResult.largestFiles.map((item) => (
              <SelectableFileRow
                key={item.path}
                item={item}
                checked={selected.has(item.path)}
                onToggle={() => togglePath(item.path)}
                onPreview={() => setPreviewItem(item)}
              />
            ))}
          </ul>
        )
      ) : null}

      {filter === 'messenger' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--ink-muted)]">WhatsApp Received</p>
              <p className="font-mono-tech tabular-nums mt-1 text-base font-semibold">
                {formatBytes(scanResult.whatsappReceivedBytes)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--ink-muted)]">
                WhatsApp Sent (Safe to Archive)
              </p>
              <p className="font-mono-tech tabular-nums mt-1 text-base font-semibold text-[var(--status-warn)]">
                {formatBytes(scanResult.whatsappSentBytes)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--ink-muted)]">Telegram Bloat</p>
              <p className="font-mono-tech tabular-nums mt-1 text-base font-semibold">
                {formatBytes(scanResult.telegramBytes)}
              </p>
            </div>
          </div>

          {scanResult.whatsappSentFiles.length === 0 ? (
            <p className="rounded-xl bg-[var(--bg-subtle)] p-5 text-center text-xs text-[var(--ink-secondary)]">
              No WhatsApp Sent or cache files found.
            </p>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  const allSelected = scanResult.whatsappSentFiles.every((f) =>
                    selected.has(f.path)
                  );
                  for (const f of scanResult.whatsappSentFiles) {
                    const isChecked = selected.has(f.path);
                    if (allSelected ? isChecked : !isChecked) togglePath(f.path);
                  }
                }}
                className="min-h-[40px] cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--accent)] active:scale-[0.97]"
              >
                Select All WhatsApp Sent ({scanResult.whatsappSentFiles.length})
              </button>
              <ul className="space-y-1.5">
                {scanResult.whatsappSentFiles.map((item) => (
                  <SelectableFileRow
                    key={item.path}
                    item={item}
                    checked={selected.has(item.path)}
                    onToggle={() => togglePath(item.path)}
                    onPreview={() => setPreviewItem(item)}
                  />
                ))}
              </ul>
            </div>
          )}

          {telegramItems.length > 0 ? (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-[var(--ink-primary)]">
                Large Telegram Files ({telegramItems.length})
              </p>
              <ul className="space-y-1.5">
                {telegramItems.map((item) => (
                  <SelectableFileRow
                    key={item.path}
                    item={item}
                    checked={selected.has(item.path)}
                    onToggle={() => togglePath(item.path)}
                    onPreview={() => setPreviewItem(item)}
                  />
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {filter === 'apks' ? (
        scanResult.oldApks.length === 0 ? (
          <p className="rounded-xl bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--ink-secondary)]">
            No old APK installers found.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {scanResult.oldApks.map((item) => (
              <SelectableFileRow
                key={item.path}
                item={item}
                checked={selected.has(item.path)}
                onToggle={() => togglePath(item.path)}
                onPreview={() => setPreviewItem(item)}
              />
            ))}
          </ul>
        )
      ) : null}

      {filter === 'empty' ? (
        scanResult.emptyFolders.length === 0 ? (
          <p className="rounded-xl bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--ink-secondary)]">
            No empty or corpse folders detected.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {scanResult.emptyFolders.map((folderPath) => {
              const checked = selected.has(folderPath);
              return (
                <li key={folderPath}>
                  <button
                    type="button"
                    onClick={() => togglePath(folderPath)}
                    className="flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-left active:scale-[0.99]"
                  >
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                      style={{
                        backgroundColor: checked ? 'var(--accent)' : 'var(--bg-surface)',
                        borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
                        color: 'var(--accent-ink)',
                      }}
                    >
                      {checked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
                    </span>
                    <p
                      title={folderPath}
                      className="font-mono-tech break-all text-xs text-[var(--ink-primary)] sm:truncate sm:break-normal"
                    >
                      {middleTruncate(folderPath, 46)}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )
      ) : null}

      <FilePreviewSheet
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.name ?? ''}
        subtitle={previewItem?.path}
        filePath={previewItem?.path}
        sizeBytes={previewItem?.sizeBytes}
        mtimeMs={previewItem?.mtimeMs}
      />
    </section>
  );
}
