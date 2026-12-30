import { useState } from 'react';
import { HelpCircle, ShieldCheck } from 'lucide-react';
import { HELP_GLOSSARY, type HelpTopicId } from '../../lib/helpGlossary';
import { BottomSheet } from './BottomSheet';

interface HelpTipButtonProps {
  topic: HelpTopicId;
  label?: string;
  compact?: boolean;
}

export function HelpTipButton({ topic, label, compact = false }: HelpTipButtonProps) {
  const [open, setOpen] = useState(false);
  const entry = HELP_GLOSSARY[topic];

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={label ?? `Learn more: ${entry.title}`}
        className={
          compact
            ? 'inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-tonal)] hover:text-[var(--accent)] active:scale-[0.95]'
            : 'inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-tonal)] px-3 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-[0.97]'
        }
      >
        <HelpCircle className={compact ? 'h-4 w-4' : 'h-4 w-4 shrink-0'} strokeWidth={2} />
        {!compact ? <span>{label ?? 'What is this?'}</span> : null}
      </button>

      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title={entry.title}
        description={entry.summary}
        footer={
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-h-[48px] w-full cursor-pointer rounded-2xl text-sm font-semibold active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            Got it
          </button>
        }
      >
        <div className="space-y-4">
          <ul className="space-y-2.5">
            {entry.bullets.map((bullet, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-2xl bg-[var(--bg-tonal)] px-3.5 py-3 text-sm leading-relaxed text-[var(--ink-primary)]"
              >
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>

          <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tonal)] p-3.5 text-sm text-[var(--ink-primary)]">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-success)]"
              strokeWidth={2}
            />
            <span className="font-medium">{entry.reassurance}</span>
          </div>
        </div>
      </BottomSheet>
    </>
  );
}
