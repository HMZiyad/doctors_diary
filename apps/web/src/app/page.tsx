'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import { Calendar, CheckCircle2, Sparkles, Users } from 'lucide-react';
import Link from 'next/link';
import { fetchApiHealth } from '@/lib/api';

export default function HomePage() {
  const { toast } = useToast();
  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: fetchApiHealth,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Welcome to Dental CRM
          </h1>
          <p className="text-sm md:text-base text-[var(--color-text-secondary)]">
            Foundation shell ready for phone, chairside tablet, and desktop.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {healthQuery.isPending ? (
            <Badge tone="neutral">Checking API…</Badge>
          ) : healthQuery.isError ? (
            <Badge tone="danger">API unreachable</Badge>
          ) : (
            <Badge tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}>
              API healthy
            </Badge>
          )}
          <Button
            variant="secondary"
            onClick={() =>
              toast({
                title: 'Sample notification',
                description: 'Reversible actions show an Undo option.',
                tone: 'success',
                undoLabel: 'Undo',
                onUndo: () => {
                  toast({ title: 'Action undone' });
                },
              })
            }
          >
            Test Undo Toast
          </Button>
        </div>
      </div>

      <AlertBanner tone="info" title="Phase 0: Foundation active">
        Authentication, clinic onboarding, patients, odontogram, scheduling, and billing will be
        enabled step by step in Phases 1–7.
      </AlertBanner>

      {healthQuery.isPending ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                <span>Today&apos;s Schedule</span>
              </CardTitle>
              <CardDescription>Multi-chair day & week views</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-[var(--color-text-secondary)]">
                No appointments scheduled yet. Calendar and live chair queue arrive in Phase 4.
              </p>
              <Button variant="secondary" asChild>
                <Link href="/calendar">Open Calendar</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                <span>Patient Records &amp; Chart</span>
              </CardTitle>
              <CardDescription>Sticky alerts &amp; append-only odontogram</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-[var(--color-text-secondary)]">
                Patient profiles, allergy banners, and consent signing arrive in Phase 2, followed
                by the interactive dental chart in Phase 3.
              </p>
              <Button variant="secondary" asChild>
                <Link href="/patients">Open Patients</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                <span>Design System Ready</span>
              </CardTitle>
              <CardDescription>Light &amp; dark tokens · WCAG 2.2 AA</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-[var(--color-text-secondary)]">
                Try toggling light and dark mode in the top bar, or resizing from 375 px phone to
                desktop.
              </p>
              <Button variant="secondary" asChild>
                <Link href="/settings">View Settings Shell</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      <EmptyState
        title="No clinic activity yet"
        description="Once Phase 1 authentication and onboarding are complete, you can sign in with demo staff accounts or set up your clinic."
        action={
          <Button asChild>
            <Link href="/patients">Explore Patient Shell</Link>
          </Button>
        }
      />
    </div>
  );
}
