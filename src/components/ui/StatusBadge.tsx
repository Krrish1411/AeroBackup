import type { ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

export type StatusTone = 'success' | 'warn' | 'danger' | 'accent' | 'neutral';

interface StatusBadgeProps {
  tone: StatusTone;
  label: string;
  icon?: ReactNode;
  className?: string;
}

const TONE_STYLES: Record<
  StatusTone,
  { color: string; border: string; bg: string; defaultIcon: ReactNode }
> = {
  success: {
    color: 'var(--status-success)',
    border: 'color-mix(in srgb, var(--status-success) 35%, transparent)',
    bg: 'color-mix(in srgb, var(--status-success) 12%, transparent)',
    defaultIcon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />,
  },
  warn: {
    color: 'var(--status-warn)',
    border: 'color-mix(in srgb, var(--status-warn) 35%, transparent)',
    bg: 'color-mix(in srgb, var(--status-warn) 12%, transparent)',
    defaultIcon: <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />,
  },
  danger: {
    color: 'var(--status-danger)',
    border: 'color-mix(in srgb, var(--status-danger) 35%, transparent)',
    bg: 'color-mix(in srgb, var(--status-danger) 12%, transparent)',
    defaultIcon: <ShieldAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />,
  },
  accent: {
    color: 'var(--accent)',
    border: 'color-mix(in srgb, var(--accent) 35%, transparent)',
    bg: 'var(--accent-soft)',
    defaultIcon: <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />,
  },
  neutral: {
    color: 'var(--ink-secondary)',
    border: 'var(--border-subtle)',
    bg: 'var(--bg-subtle)',
    defaultIcon: <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />,
  },
};

export function StatusBadge({
  tone,
  label,
  icon,
  className = '',
}: StatusBadgeProps) {
  const style = TONE_STYLES[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-tight ${className}`}
      style={{
        color: style.color,
        borderColor: style.border,
        backgroundColor: style.bg,
      }}
    >
      {icon ?? style.defaultIcon}
      <span>{label}</span>
    </span>
  );
}
