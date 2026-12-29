import { ChevronRight } from 'lucide-react';
import type { CategoryBreakdown } from '../../../bridge/types';
import { formatBytes } from '../../../lib/formatBytes';
import { useContainerWidth } from '../../../lib/useContainerWidth';

const SEGMENT_COLORS = [
  'var(--accent)',
  '#3B82F6',
  'var(--status-warn)',
  'var(--status-success)',
  '#8B5CF6',
  'var(--status-danger)',
  'var(--ink-secondary)',
  'var(--ink-muted)',
];

interface StorageDonutChartProps {
  usedBytes: number;
  capacityBytes: number;
  freeBytes?: number;
  categories: CategoryBreakdown[];
}

export function StorageDonutChart({
  usedBytes,
  capacityBytes,
  freeBytes,
  categories,
}: StorageDonutChartProps) {
  const { ref, width } = useContainerWidth(220);
  const size = Math.min(220, width);
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeCap = Math.max(capacityBytes, usedBytes, 1);
  const computedFree =
    typeof freeBytes === 'number' ? Math.max(0, freeBytes) : Math.max(0, safeCap - usedBytes);

  const slices = categories.slice(0, 8);
  let cumulative = 0;

  return (
    <div ref={ref} className="flex flex-col items-center justify-center py-2">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`Storage used: ${formatBytes(usedBytes)} of ${formatBytes(safeCap)}`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--bg-subtle)"
          strokeWidth={strokeWidth}
        />
        {slices.map((cat, idx) => {
          const frac = Math.max(0, cat.bytes / safeCap);
          const dashLen = frac * circumference;
          const dashOffset = -cumulative * circumference;
          cumulative += frac;
          if (dashLen <= 0.5) return null;
          return (
            <circle
              key={cat.category}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={SEGMENT_COLORS[idx % SEGMENT_COLORS.length]}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dashLen} ${circumference}`}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              strokeLinecap="butt"
            />
          );
        })}
        <text
          x={size / 2}
          y={size / 2 - 12}
          textAnchor="middle"
          fill="var(--ink-primary)"
          className="font-mono-tech tabular-nums text-lg font-semibold"
        >
          {formatBytes(usedBytes)}
        </text>
        <text
          x={size / 2}
          y={size / 2 + 8}
          textAnchor="middle"
          fill="var(--ink-muted)"
          className="text-[11px]"
        >
          of {formatBytes(safeCap)}
        </text>
        <text
          x={size / 2}
          y={size / 2 + 26}
          textAnchor="middle"
          fill="var(--status-success)"
          className="font-mono-tech tabular-nums text-[11px] font-medium"
        >
          {formatBytes(computedFree)} free
        </text>
      </svg>
    </div>
  );
}

interface CategoryBarChartProps {
  categories: CategoryBreakdown[];
  onSelectCategory?: (category: string) => void;
}

export function CategoryBarChart({
  categories,
  onSelectCategory,
}: CategoryBarChartProps) {
  const { ref, width } = useContainerWidth(260);
  const compact = width < 420;
  const maxBytes = Math.max(
    ...categories.map((c) => c.bytes),
    1
  );

  return (
    <div ref={ref} className="space-y-2.5">
      {categories.map((cat, idx) => {
        const pct = cat.bytes > 0 ? Math.max(2, (cat.bytes / maxBytes) * 100) : 0;
        const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
        const clickable =
          Boolean(onSelectCategory) &&
          (cat.category === 'Installed Apps' || cat.category === 'System Apps');
        const content = (
          <>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 font-medium text-[var(--ink-primary)]">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span>{cat.category}</span>
                {!compact && cat.fileCount > 0 ? (
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    ({cat.fileCount})
                  </span>
                ) : null}
              </span>
              <span className="inline-flex items-center gap-1 font-mono-tech tabular-nums text-[var(--ink-secondary)]">
                <span>{formatBytes(cat.bytes)}</span>
                {clickable ? <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} /> : null}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${pct}%`,
                  backgroundColor: color,
                  transition: 'width 220ms var(--ease-enter)',
                }}
              />
            </div>
          </>
        );
        return clickable ? (
          <button
            key={cat.category}
            type="button"
            onClick={() => onSelectCategory?.(cat.category)}
            className="block w-full cursor-pointer space-y-1 rounded-lg p-1 text-left transition-colors hover-surface active:scale-[0.99]"
          >
            {content}
          </button>
        ) : (
          <div key={cat.category} className="space-y-1 px-1">
            {content}
          </div>
        );
      })}
    </div>
  );
}
