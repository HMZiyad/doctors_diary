import * as React from 'react';
import { AlertTriangle, Info, WifiOff } from 'lucide-react';
import { cn } from '../utils/cn';

export type AlertTone = 'danger' | 'warning' | 'info' | 'offline';

export interface AlertBannerProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: AlertTone;
  title?: string;
  action?: React.ReactNode;
}

const alertClasses: Record<AlertTone, string> = {
  danger:
    'bg-[var(--color-danger-soft)] border-[var(--color-danger)] text-[var(--color-danger-text)]',
  warning:
    'bg-[var(--color-warning-soft)] border-[var(--color-warning)] text-[var(--color-warning-text)]',
  info: 'bg-[var(--color-info-soft)] border-[var(--color-info)] text-[var(--color-info-text)]',
  offline:
    'bg-[var(--color-surface-subtle)] border-[var(--color-warning)] text-[var(--color-text-primary)]',
};

export function AlertBanner({
  tone = 'info',
  title,
  action,
  className,
  children,
  ...props
}: AlertBannerProps) {
  const Icon = tone === 'offline' ? WifiOff : tone === 'info' ? Info : AlertTriangle;

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-sm',
        alertClasses[tone],
        className,
      )}
      {...props}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5">
          {title ? <p className="font-semibold">{title}</p> : null}
          <div>{children}</div>
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
