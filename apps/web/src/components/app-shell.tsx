'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CreditCard,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Sun,
  UserPlus,
  Users,
} from 'lucide-react';
import type { PatientSummary, Permission } from '@dental-crm/shared';
import { Badge, Button, Input, ResponsiveSheet, Skeleton, cn, useToast } from '@dental-crm/ui';
import { patientsApi, reportsApi } from '@/lib/api';
import { isPublicAuthPath, useAuth } from '@/lib/auth';
import { useTheme } from './providers';

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  requiredAnyPermissions?: readonly Permission[];
}

const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'Home', shortLabel: 'Home', icon: Home },
  {
    href: '/calendar',
    label: 'Calendar',
    shortLabel: 'Calendar',
    icon: Calendar,
    requiredAnyPermissions: ['appointments:read'],
  },
  {
    href: '/patients',
    label: 'Patients',
    shortLabel: 'Patients',
    icon: Users,
    requiredAnyPermissions: ['patients:read'],
  },
  {
    href: '/billing',
    label: 'Billing',
    shortLabel: 'Billing',
    icon: CreditCard,
    requiredAnyPermissions: ['billing:read'],
  },
  {
    href: '/clinic',
    label: 'Clinic',
    shortLabel: 'Clinic',
    icon: Building2,
    requiredAnyPermissions: ['inventory:read', 'expenses:read'],
  },
  {
    href: '/messages',
    label: 'Messages',
    shortLabel: 'Messages',
    icon: MessageSquare,
    requiredAnyPermissions: ['patients:read', 'appointments:read'],
  },
  {
    href: '/reports',
    label: 'Reports',
    shortLabel: 'Reports',
    icon: BarChart3,
    requiredAnyPermissions: ['reports:financial', 'reports:clinical'],
  },
  {
    href: '/settings',
    label: 'Settings',
    shortLabel: 'Settings',
    icon: Settings,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { toast } = useToast();
  const { status, user, clinic, can, logout } = useAuth();
  const [railExpanded, setRailExpanded] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = React.useState(false);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchResults, setSearchResults] = React.useState<PatientSummary[]>([]);
  const [searchLoading, setSearchLoading] = React.useState(false);
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);
  const prefetchedRef = React.useRef<Set<string>>(new Set());

  const onAuthRoute = isPublicAuthPath(pathname);

  const visibleNavItems = React.useMemo(
    () =>
      NAV_ITEMS.filter(
        (item) => !item.requiredAnyPermissions || item.requiredAnyPermissions.some((p) => can(p)),
      ),
    [can],
  );

  React.useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const prefetchRoute = React.useCallback(
    (href: string) => {
      if (prefetchedRef.current.has(href)) return;
      prefetchedRef.current.add(href);
      router.prefetch(href);
    },
    [router],
  );

  // Quietly pre-warm sidebar routes after initial render so tab switching feels instant.
  React.useEffect(() => {
    if (onAuthRoute || status !== 'authenticated') return;
    const targets = visibleNavItems.map((item) => item.href).filter((href) => href !== pathname);
    const timers: number[] = [];
    targets.forEach((href, index) => {
      const timer = window.setTimeout(
        () => {
          prefetchRoute(href);
        },
        400 + index * 180,
      );
      timers.push(timer);
    });
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [onAuthRoute, status, visibleNavItems, pathname, prefetchRoute]);

  const notificationsQuery = useQuery({
    queryKey: ['clinic-notifications', user?.id, clinic?.id],
    queryFn: () => reportsApi.getNotifications(),
    enabled: status === 'authenticated' && !onAuthRoute,
    refetchInterval: 60_000,
  });
  const totalNotifications = notificationsQuery.data?.totalCount ?? 0;

  React.useEffect(() => {
    if (!searchOpen || !can('patients:read')) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length === 0) {
      setSearchResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await patientsApi.list({ query: trimmed, limit: 8 });
        if (active) setSearchResults(res.items);
      } catch {
        if (active) setSearchResults([]);
      } finally {
        if (active) setSearchLoading(false);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchOpen, searchQuery, can]);

  React.useEffect(() => {
    if (onAuthRoute || status !== 'authenticated') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onAuthRoute, status]);

  if (onAuthRoute) {
    return (
      <div className="min-h-dvh bg-[var(--color-bg)] text-[var(--color-text-primary)] flex flex-col">
        <div className="fixed top-3 right-3 z-30">
          <Button
            variant="ghost"
            size="icon"
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Moon className="h-5 w-5" aria-hidden="true" />
            )}
          </Button>
        </div>
        <main id="main-content" className="flex-1 flex items-center justify-center p-4 md:p-8">
          {children}
        </main>
      </div>
    );
  }

  if (status !== 'authenticated' || !user) {
    return (
      <div
        aria-busy="true"
        className="min-h-dvh bg-[var(--color-bg)] text-[var(--color-text-primary)] flex items-center justify-center p-6"
      >
        <div className="w-full max-w-md space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  const phonePrimaryItems = visibleNavItems.slice(0, 4);
  const phoneMoreItems = visibleNavItems.slice(4);

  const toggleTheme = () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    toast({
      title: `Switched to ${next} mode`,
      tone: 'default',
    });
  };

  const isActive = (href: string) => {
    const target = pendingHref ?? pathname;
    return href === '/' ? target === '/' : target.startsWith(href);
  };

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      {/* Skip link for keyboard users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-[var(--radius-control)] focus:bg-[var(--color-primary-dark)] focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to main content
      </a>

      {/* Tablet (md..lg) collapsible rail & Desktop (lg+) persistent sidebar */}
      <aside
        aria-label="Main navigation"
        className={cn(
          'hidden md:flex flex-col shrink-0 border-r border-[var(--color-border)] bg-[var(--color-surface)]',
          'transition-[width] duration-[var(--duration-normal)] ease-[var(--ease-out)]',
          railExpanded ? 'w-56' : 'w-20 lg:w-64',
        )}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--color-border)]">
          <Link
            href="/"
            aria-label="Dental CRM Home"
            className="flex items-center gap-2.5 font-semibold text-[var(--color-text-primary)] min-h-[44px] min-w-0"
          >
            <span
              className="h-9 w-9 rounded-[var(--radius-control)] bg-[var(--color-primary-dark)] dark:bg-[var(--color-primary)] text-white dark:text-[#0b1820] flex items-center justify-center font-bold shrink-0"
              aria-hidden="true"
            >
              {(clinic?.name?.[0] ?? 'D').toUpperCase()}
            </span>
            <span className={cn('truncate', !railExpanded && 'hidden lg:inline')}>
              {clinic?.name ?? 'Dental CRM'}
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden shrink-0"
            aria-label={railExpanded ? 'Collapse navigation rail' : 'Expand navigation rail'}
            onClick={() => setRailExpanded((v) => !v)}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>

        <nav className="flex-1 p-3 flex flex-col gap-1" aria-label="Sidebar">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                title={!railExpanded ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                onMouseEnter={() => prefetchRoute(item.href)}
                onFocus={() => prefetchRoute(item.href)}
                onClick={() => {
                  if (item.href !== pathname) setPendingHref(item.href);
                }}
                className={cn(
                  'min-h-[44px] px-3 rounded-[var(--radius-control)] flex items-center gap-3 text-sm font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]',
                  !railExpanded && 'md:justify-center lg:justify-start',
                  active
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]',
                )}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden={true} />
                <span className={cn(!railExpanded && 'md:hidden lg:inline')}>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--color-border)] space-y-2">
          <div className={cn('px-2 space-y-1', !railExpanded && 'md:hidden lg:block')}>
            <p className="text-sm font-medium text-[var(--color-text-primary)] truncate">
              {user.name}
            </p>
            <div className="flex items-center gap-2">
              <Badge tone="info" className="capitalize">
                {user.role}
              </Badge>
            </div>
          </div>
          <Button
            variant="ghost"
            className={cn(
              'w-full justify-start',
              !railExpanded && 'md:justify-center lg:justify-start',
            )}
            aria-label="Sign out"
            onClick={() => void logout()}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={cn(!railExpanded && 'md:hidden lg:inline')}>Sign out</span>
          </Button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-16 px-4 md:px-6 lg:px-8 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 md:hidden min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold text-[var(--color-text-primary)] min-h-[44px] min-w-0"
            >
              <span
                className="h-8 w-8 rounded-[var(--radius-control)] bg-[var(--color-primary-dark)] dark:bg-[var(--color-primary)] text-white dark:text-[#0b1820] flex items-center justify-center font-bold shrink-0"
                aria-hidden="true"
              >
                {(clinic?.name?.[0] ?? 'D').toUpperCase()}
              </span>
              <span className="truncate">{clinic?.name ?? 'Dental CRM'}</span>
            </Link>
          </div>

          <div className="hidden md:flex flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="w-full min-h-[44px] px-3.5 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] text-sm text-[var(--color-text-secondary)] flex items-center justify-between hover:border-[var(--color-primary)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]"
            >
              <span className="flex items-center gap-2">
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Search patients, appointments, invoices…</span>
              </span>
              <kbd className="hidden lg:inline-block rounded border border-[var(--color-border)] px-1.5 py-0.5 text-xs">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Search"
              onClick={() => setSearchOpen(true)}
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              aria-label="Quick actions"
              onClick={() => setQuickActionsOpen(true)}
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="relative"
              aria-label={
                totalNotifications > 0
                  ? `Notifications (${totalNotifications} active)`
                  : 'Notifications'
              }
              onClick={() => setNotificationsOpen(true)}
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              {totalNotifications > 0 ? (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--color-danger)] text-white text-[10px] font-bold flex items-center justify-center leading-none">
                  {totalNotifications > 99 ? '99+' : totalNotifications}
                </span>
              ) : null}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              aria-label={
                resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
              }
              onClick={toggleTheme}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5" aria-hidden="true" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Sign out"
              onClick={() => void logout()}
            >
              <LogOut className="h-5 w-5" aria-hidden="true" />
            </Button>
          </div>
        </header>

        {/* Page content */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-[1440px] mx-auto p-4 md:p-6 lg:p-8 pb-24 md:pb-8 focus:outline-none"
        >
          {children}
        </main>
      </div>

      {/* Phone (< md) bottom tab bar (max 5 items) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border)] bg-[var(--color-surface)] pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="grid grid-cols-5">
          {phonePrimaryItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  onMouseEnter={() => prefetchRoute(item.href)}
                  onClick={() => {
                    if (item.href !== pathname) setPendingHref(item.href);
                  }}
                  className={cn(
                    'min-h-[56px] flex flex-col items-center justify-center gap-1 text-xs font-medium',
                    'focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-focus-ring)]',
                    active
                      ? 'text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]'
                      : 'text-[var(--color-text-secondary)]',
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden={true} />
                  <span>{item.shortLabel}</span>
                </Link>
              </li>
            );
          })}
          {phoneMoreItems.length > 0 ? (
            <li>
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-expanded={moreOpen}
                className="w-full min-h-[56px] flex flex-col items-center justify-center gap-1 text-xs font-medium text-[var(--color-text-secondary)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-focus-ring)]"
              >
                <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                <span>More</span>
              </button>
            </li>
          ) : null}
        </ul>
      </nav>

      {/* Phone "More" sheet */}
      <ResponsiveSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        title="More sections"
        description={`${user.name} (${user.role})`}
      >
        <div className="flex flex-col gap-2">
          {phoneMoreItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className={cn(
                  'min-h-[48px] px-4 rounded-[var(--radius-control)] flex items-center gap-3 text-base font-medium border',
                  active
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)]',
                )}
              >
                <Icon className="h-5 w-5" aria-hidden={true} />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <Button
            variant="secondary"
            className="mt-2 justify-start"
            onClick={() => {
              setMoreOpen(false);
              void logout();
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </div>
      </ResponsiveSheet>

      {/* Quick Actions Sheet */}
      <ResponsiveSheet
        open={quickActionsOpen}
        onOpenChange={setQuickActionsOpen}
        desktopMode="dialog"
        title="Quick actions"
        description="Start a common task in one tap."
      >
        <div className="flex flex-col gap-2">
          {can('appointments:write') ? (
            <Button
              className="justify-start"
              onClick={() => {
                setQuickActionsOpen(false);
                router.push('/calendar?new=1');
              }}
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>New appointment</span>
            </Button>
          ) : null}
          {can('patients:write') ? (
            <Button
              variant={can('appointments:write') ? 'secondary' : 'primary'}
              className="justify-start"
              onClick={() => {
                setQuickActionsOpen(false);
                router.push('/patients?new=1');
              }}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>New patient</span>
            </Button>
          ) : null}
          {can('billing:write') ? (
            <Button
              variant={can('appointments:write') || can('patients:write') ? 'secondary' : 'primary'}
              className="justify-start"
              onClick={() => {
                setQuickActionsOpen(false);
                router.push('/billing');
              }}
            >
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              <span>Record payment &amp; Billing</span>
            </Button>
          ) : null}
          {can('expenses:write') ? (
            <Button
              variant={
                can('appointments:write') || can('patients:write') || can('billing:write')
                  ? 'secondary'
                  : 'primary'
              }
              className="justify-start"
              onClick={() => {
                setQuickActionsOpen(false);
                router.push('/clinic?tab=expenses');
              }}
            >
              <Building2 className="h-4 w-4" aria-hidden="true" />
              <span>Add expense</span>
            </Button>
          ) : null}
          {!can('patients:write') &&
          !can('appointments:write') &&
          !can('billing:write') &&
          !can('expenses:write') ? (
            <p className="text-sm text-[var(--color-text-secondary)]">
              No quick creation shortcuts are available for your role yet.
            </p>
          ) : null}
        </div>
      </ResponsiveSheet>

      {/* Global Search Sheet */}
      <ResponsiveSheet
        open={searchOpen}
        onOpenChange={(open) => {
          setSearchOpen(open);
          if (!open) {
            setSearchQuery('');
            setSearchResults([]);
          }
        }}
        desktopMode="dialog"
        title="Quick search"
        description="Search patients by name, phone number, or chart ID."
      >
        {can('patients:read') ? (
          <div className="space-y-4">
            <Input
              autoFocus
              type="search"
              aria-label="Search patients"
              placeholder="Type a name, phone, or PT-1001…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchLoading ? (
              <Skeleton className="h-20 w-full" />
            ) : searchQuery.trim().length === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)]">
                Start typing to jump straight to a patient record.
              </p>
            ) : searchResults.length === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)]">
                No patients match &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--color-border)] rounded-[var(--radius-control)] border border-[var(--color-border)]">
                {searchResults.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/patients/${p.id}`}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-center justify-between gap-3 px-3.5 py-3 min-h-[48px] hover:bg-[var(--color-surface-subtle)]"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-sm text-[var(--color-text-primary)] truncate">
                          {p.name}
                        </div>
                        <div className="text-xs text-[var(--color-text-secondary)]">
                          {p.chartNumber} · {p.phone}
                        </div>
                      </div>
                      {p.allergies.length > 0 ? (
                        <Badge
                          tone="danger"
                          icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          Allergy
                        </Badge>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-sm text-[var(--color-text-secondary)]">
            Patient search requires patient directory access.
          </p>
        )}
      </ResponsiveSheet>

      {/* Clinic Notifications Sheet */}
      <ResponsiveSheet
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        title="Clinic Alerts & Notifications"
        description={
          totalNotifications > 0
            ? `${totalNotifications} active alert item${totalNotifications === 1 ? '' : 's'} for your role.`
            : 'All inventory, servicing, billing, and queue items look healthy.'
        }
      >
        {notificationsQuery.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : notificationsQuery.data && notificationsQuery.data.items.length > 0 ? (
          <ul className="space-y-2.5">
            {notificationsQuery.data.items.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  onClick={() => setNotificationsOpen(false)}
                  className="block rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 hover:bg-[var(--color-surface-subtle)] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--color-text-primary)]">
                        {item.title}
                      </p>
                      <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                        {item.description}
                      </p>
                    </div>
                    <Badge tone={item.severity}>{item.count}</Badge>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--color-text-secondary)]">
            No urgent alerts right now. You are all caught up.
          </p>
        )}
      </ResponsiveSheet>
    </div>
  );
}
