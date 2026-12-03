import * as React from 'react';
import { AlertTriangle, Inbox, Lock } from 'lucide-react';
import { Card } from './card';
import { Button } from './button';

export interface StateViewProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export function EmptyState({ title, description, action, icon }: StateViewProps) {
  return (
    <Card className="p-8 text-center flex flex-col items-center gap-3">
      <div className="h-12 w-12 rounded-full bg-[var(--color-surface-subtle)] flex items-center justify-center text-[var(--color-text-secondary)]">
        {icon ?? <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>
      <div className="space-y-1 max-w-md">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">{title}</h2>
        <p className="text-sm text-[var(--color-text-secondary)]">{description}</p>
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </Card>
  );
}

export function ErrorState({
  title = "We couldn't load this page",
  description = 'Please check your connection and try again.',
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="p-8 text-center flex flex-col items-center gap-3" role="alert">
      <div className="h-12 w-12 rounded-full bg-[var(--color-danger-soft)] flex items-center justify-center text-[var(--color-danger-text)]">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <div className="space-y-1 max-w-md">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">{title}</h2>
        <p className="text-sm text-[var(--color-text-secondary)]">{description}</p>
      </div>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </Card>
  );
}

export function NoPermissionState({
  area = 'this area',
}: {
  area?: string;
}) {
  return (
    <Card className="p-8 text-center flex flex-col items-center gap-3">
      <div className="h-12 w-12 rounded-full bg-[var(--color-surface-subtle)] flex items-center justify-center text-[var(--color-text-secondary)]">
        <Lock className="h-6 w-6" aria-hidden="true" />
      </div>
      <div className="space-y-1 max-w-md">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
          Access restricted
        </h2>
        <p className="text-sm text-[var(--color-text-secondary)]">
          You don&apos;t have access to {area}. Ask your clinic owner if you need it.
        </p>
      </div>
    </Card>
  );
}
