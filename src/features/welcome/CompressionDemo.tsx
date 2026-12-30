import { useState } from 'react';
import { KpiNumber } from '../../components/ui/KpiNumber';
import { SlidingTabs } from '../../components/ui/SlidingTabs';

const PRESETS = [
  { id: 'balanced', label: 'Balanced Phone' },
  { id: 'photo', label: 'Photo Heavy' },
  { id: 'whatsapp', label: 'Chat Heavy' },
] as const;

type PresetId = (typeof PRESETS)[number]['id'];

const PRESET_DATA: Record<
  PresetId,
  { photosGb: number; waDupGb: number; docsSmsGb: number; videosGb: number }
> = {
  balanced: { photosGb: 18, waDupGb: 6, docsSmsGb: 4, videosGb: 20 },
  photo: { photosGb: 42, waDupGb: 4, docsSmsGb: 2, videosGb: 12 },
  whatsapp: { photosGb: 12, waDupGb: 18, docsSmsGb: 8, videosGb: 10 },
};

export function CompressionDemo() {
  const [preset, setPreset] = useState<PresetId>('balanced');
  const [photoScale, setPhotoScale] = useState(1);

  const d = PRESET_DATA[preset];
  const photos = d.photosGb * photoScale;
  const rawTotal = photos + d.waDupGb + d.docsSmsGb + d.videosGb;

  const photoSaved = photos * 0.18;
  const dedupSaved = d.waDupGb;
  const textSaved = d.docsSmsGb * 0.68;
  const totalSaved = photoSaved + dedupSaved + textSaved;
  const finalSize = Math.max(0, rawTotal - totalSaved);

  return (
    <section className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
          Smart Space Saver Preview
        </p>
        <h2 className="text-lg font-semibold">
          See how much space AeroBackup saves — with 100% original quality kept.
        </h2>
      </div>

      <SlidingTabs
        items={PRESETS}
        value={preset}
        onChange={setPreset}
        ariaLabel="Sample device storage profile"
      />

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[var(--ink-secondary)]">Camera Photo Library Scale</span>
          <span className="font-mono-tech tabular-nums font-medium">{photos.toFixed(0)} GB</span>
        </div>
        <input
          type="range"
          min={0.5}
          max={2}
          step={0.1}
          value={photoScale}
          onChange={(e) => setPhotoScale(Number(e.target.value))}
          aria-label="Scale photo library size"
          className="h-3 w-full cursor-pointer accent-[var(--accent)]"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3.5">
          <p className="text-xs text-[var(--ink-secondary)]">Original Size</p>
          <KpiNumber value={rawTotal} suffix="GB" />
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3.5">
          <p className="text-xs text-[var(--ink-secondary)]">Backup Size</p>
          <KpiNumber value={finalSize} suffix="GB" />
        </div>
        <div className="rounded-2xl border border-[var(--status-success)]/35 bg-[var(--bg-success-soft)] p-3.5">
          <p className="text-xs font-medium text-[var(--status-success)]">Saved Without Loss</p>
          <KpiNumber value={totalSaved} suffix="GB" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs text-[var(--ink-secondary)] sm:grid-cols-4">
        <div className="rounded-xl bg-[var(--bg-tonal)] p-3">
          <p className="font-medium text-[var(--ink-primary)]">Smart Photo Packing</p>
          <p className="font-mono-tech tabular-nums text-[var(--status-success)]">
            -{photoSaved.toFixed(1)} GB (-18%)
          </p>
        </div>
        <div className="rounded-xl bg-[var(--bg-tonal)] p-3">
          <p className="font-medium text-[var(--ink-primary)]">Duplicates</p>
          <p className="font-mono-tech tabular-nums text-[var(--status-success)]">
            -{dedupSaved.toFixed(1)} GB (-100%)
          </p>
        </div>
        <div className="rounded-xl bg-[var(--bg-tonal)] p-3">
          <p className="font-medium text-[var(--ink-primary)]">Messages &amp; Docs</p>
          <p className="font-mono-tech tabular-nums text-[var(--status-success)]">
            -{textSaved.toFixed(1)} GB (-68%)
          </p>
        </div>
        <div className="rounded-xl bg-[var(--bg-tonal)] p-3">
          <p className="font-medium text-[var(--ink-primary)]">Videos</p>
          <p className="font-mono-tech tabular-nums text-[var(--ink-muted)]">
            Original Kept (0%)
          </p>
        </div>
      </div>
    </section>
  );
}
