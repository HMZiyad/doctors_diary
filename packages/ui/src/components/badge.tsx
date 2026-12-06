import * as React from 'react';
import { AlertTriangle, CheckCircle2, Info, MinusCircle, XCircle } from 'lucide-react';
import { cn } from '../utils/cn';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  icon?: React.ReactNode;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral:
    'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] border-[var(--color-border)]',
  success: 'bg-[var(--color-success-soft)] text-[var(--color-success-text)] border-transparent',
  warning: 'bg-[var(--color-warning-soft)] text-[var(--color-warning-text)] border-transparent',
  danger: 'bg-[var(--color-danger-soft)] text-[var(--color-danger-text)] border-transparent',
  info: 'bg-[var(--color-info-soft)] text-[var(--color-info-text)] border-transparent',
};

function DefaultToneIcon({ tone }: { tone: BadgeTone }) {
  const cls = 'h-3.5 w-3.5 shrink-0';
  switch (tone) {
    case 'success':
      return <CheckCircle2 className={cls} aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className={cls} aria-hidden="true" />;
    case 'danger':
      return <XCircle className={cls} aria-hidden="true" />;
    case 'info':
      return <Info className={cls} aria-hidden="true" />;
    case 'neutral':
    default:
      return <MinusCircle className={cls} aria-hidden="true" />;
  }
}

export function Badge({ tone = 'neutral', icon, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-none',
        toneClasses[tone],
        className,
      )}
      {...props}
    >
      {icon ?? <DefaultToneIcon tone={tone} />}
      <span>{children}</span>
    </span>
  );
}
