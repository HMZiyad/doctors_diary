import {
  EmptyState,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@dental-crm/ui';
import Link from 'next/link';

export function ModuleShellPlaceholder({
  title,
  phase,
  description,
}: {
  title: string;
  phase: string;
  description: string;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[var(--color-text-primary)]">
          {title}
        </h1>
        <p className="text-sm md:text-base text-[var(--color-text-secondary)]">{description}</p>
      </div>

      <EmptyState
        title={`${title} arrives in ${phase}`}
        description="The responsive navigation shell and layout container are active. Functional workflows and demo data will populate here in the scheduled phase."
        action={
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
          >
            Back to Home
          </Link>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Design readiness</CardTitle>
          <CardDescription>Responsive breakpoints &amp; accessibility verified</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-[var(--color-text-secondary)]">
          This route renders inside the shared mobile bottom-tab / tablet side-rail / desktop
          sidebar shell with ≥44 px touch targets and light/dark CSS token support.
        </CardContent>
      </Card>
    </div>
  );
}
