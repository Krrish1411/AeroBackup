import type { CategoryBreakdown } from '../../../bridge/types';
import { formatBytes } from '../../../lib/formatBytes';
import { useContainerWidth } from '../../../lib/useContainerWidth';

const SEGMENT_COLORS = [
  'var(--accent)',
  'var(--status-warn)',
  'var(--status-success)',
  'var(--ink-secondary)',
  'var(--status-danger)',
  'var(--ink-muted)',
];

interface StorageDonutChartProps {
  usedBytes: number;
  capacityBytes: number;
  categories: CategoryBreakdown[];
}

export function StorageDonutChart({
  usedBytes,
  capacityBytes,
  categories,
}: StorageDonutChartProps) {
  const { ref, width } = useContainerWidth(220);
  const size = Math.min(220, width);
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeCap = Math.max(capacityBytes, usedBytes, 1);

  const slices = categories.slice(0, 5);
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
          y={size / 2 - 4}
          textAnchor="middle"
          fill="var(--ink-primary)"
          className="font-mono-tech tabular-nums text-lg font-semibold"
        >
          {formatBytes(usedBytes)}
        </text>
        <text
          x={size / 2}
          y={size / 2 + 16}
          textAnchor="middle"
          fill="var(--ink-muted)"
          className="text-[11px]"
        >
          of {formatBytes(safeCap)}
        </text>
      </svg>
    </div>
  );
}

interface CategoryBarChartProps {
  categories: CategoryBreakdown[];
}

export function CategoryBarChart({ categories }: CategoryBarChartProps) {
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
        return (
          <div key={cat.category} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 font-medium text-[var(--ink-primary)]">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span>{cat.category}</span>
                {!compact ? (
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    ({cat.fileCount})
                  </span>
                ) : null}
              </span>
              <span className="font-mono-tech tabular-nums text-[var(--ink-secondary)]">
                {formatBytes(cat.bytes)}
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
          </div>
        );
      })}
    </div>
  );
}
