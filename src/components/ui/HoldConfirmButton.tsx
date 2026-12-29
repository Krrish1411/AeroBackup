import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

interface HoldConfirmButtonProps {
  onConfirm: () => void;
  durationMs?: number;
  disabled?: boolean;
  label: string;
  holdingLabel?: string;
  icon?: ReactNode;
  className?: string;
}

export function HoldConfirmButton({
  onConfirm,
  durationMs = 1200,
  disabled = false,
  label,
  holdingLabel = 'Keep holding…',
  icon,
  className = '',
}: HoldConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const cancelHold = useCallback(() => {
    activeRef.current = false;
    setHolding(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startHold = useCallback(() => {
    if (disabled || activeRef.current) {
      return;
    }
    activeRef.current = true;
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      if (!activeRef.current) {
        return;
      }
      cancelHold();
      navigator.vibrate?.(18);
      onConfirm();
    }, durationMs);
  }, [cancelHold, disabled, durationMs, onConfirm]);

  useEffect(() => cancelHold, [cancelHold]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
      event.preventDefault();
      startHold();
    }
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === ' ' || event.key === 'Enter') {
      cancelHold();
    }
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onBlur={cancelHold}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      aria-label={`${label} (hold for ${(durationMs / 1000).toFixed(1)} seconds)`}
      className={`relative min-h-[44px] w-full cursor-pointer select-none overflow-hidden rounded-xl border border-[var(--status-danger)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--status-danger)] transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 origin-left bg-[var(--status-danger)] ${
          holding ? 'opacity-20' : 'opacity-0'
        }`}
        style={{
          transform: holding ? 'scaleX(1)' : 'scaleX(0)',
          transition: holding
            ? `transform ${durationMs}ms linear, opacity 120ms linear`
            : 'transform 140ms var(--ease-exit), opacity 120ms linear',
        }}
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {icon}
        <span>{holding ? holdingLabel : label}</span>
      </span>
    </button>
  );
}
