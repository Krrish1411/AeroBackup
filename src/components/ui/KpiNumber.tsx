import NumberFlow from '@number-flow/react';

interface KpiNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}

export function KpiNumber({
  value,
  prefix,
  suffix,
  decimals = 1,
  className = '',
}: KpiNumberProps) {
  const safeValue = Number.isFinite(value) ? value : 0;

  return (
    <span
      className={`tabular-nums inline-flex items-baseline font-semibold tracking-tight text-[var(--ink-primary)] ${className}`}
      style={{ fontSize: 'clamp(1.25rem, 4.5vw, 1.875rem)' }}
    >
      {prefix ? <span className="mr-0.5">{prefix}</span> : null}
      <NumberFlow
        value={safeValue}
        format={{
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }}
      />
      {suffix ? (
        <span className="ml-1 text-[0.65em] font-medium text-[var(--ink-secondary)]">
          {suffix}
        </span>
      ) : null}
    </span>
  );
}
