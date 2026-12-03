'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CreditCard,
  Home,
  Menu,
  Moon,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { Button, ResponsiveSheet, cn, useToast } from '@dental-crm/ui';
import { useTheme } from './providers';

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'Home', shortLabel: 'Home', icon: Home },
  { href: '/calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
  { href: '/patients', label: 'Patients', shortLabel: 'Patients', icon: Users },
  { href: '/billing', label: 'Billing', shortLabel: 'Billing', icon: CreditCard },
  { href: '/clinic', label: 'Clinic', shortLabel: 'Clinic', icon: Building2 },
  { href: '/reports', label: 'Reports', shortLabel: 'Reports', icon: BarChart3 },
  { href: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const PHONE_PRIMARY_ITEMS = NAV_ITEMS.slice(0, 4);
const PHONE_MORE_ITEMS = NAV_ITEMS.slice(4);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { toast } = useToast();
  const [railExpanded, setRailExpanded] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleTheme = () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    toast({
      title: `Switched to ${next} mode`,
      tone: 'default',
    });
  };

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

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
          railExpanded ? 'w-56' : 'w-20 lg:w-60',
        )}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--color-border)]">
          <Link
            href="/"
            aria-label="Dental CRM Home"
            className="flex items-center gap-2.5 font-semibold text-[var(--color-text-primary)] min-h-[44px]"
          >
            <span
              className="h-9 w-9 rounded-[var(--radius-control)] bg-[var(--color-primary-dark)] dark:bg-[var(--color-primary)] text-white dark:text-[#0b1820] flex items-center justify-center font-bold shrink-0"
              aria-hidden="true"
            >
              D
            </span>
            <span className={cn('truncate', !railExpanded && 'hidden lg:inline')}>
              Dental CRM
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label={railExpanded ? 'Collapse navigation rail' : 'Expand navigation rail'}
            onClick={() => setRailExpanded((v) => !v)}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>

        <nav className="flex-1 p-3 flex flex-col gap-1" aria-label="Sidebar">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                title={!railExpanded ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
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

        <div className="p-3 border-t border-[var(--color-border)] text-xs text-[var(--color-text-secondary)]">
          <div className={cn('px-2 py-1', !railExpanded && 'md:hidden lg:block')}>
            Phase 0 · App Shell
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-16 px-4 md:px-6 lg:px-8 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 md:hidden">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold text-[var(--color-text-primary)] min-h-[44px]"
            >
              <span
                className="h-8 w-8 rounded-[var(--radius-control)] bg-[var(--color-primary-dark)] dark:bg-[var(--color-primary)] text-white dark:text-[#0b1820] flex items-center justify-center font-bold"
                aria-hidden="true"
              >
                D
              </span>
              <span>Dental CRM</span>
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
              onClick={() =>
                toast({
                  title: 'Quick actions ready in Phase 2+',
                  description: 'New patient, appointment, and payment shortcuts will live here.',
                })
              }
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              aria-label="Notifications"
              onClick={() =>
                toast({
                  title: 'All caught up',
                  description: 'No urgent alerts right now.',
                })
              }
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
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
          {PHONE_PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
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
        </ul>
      </nav>

      {/* Phone "More" sheet */}
      <ResponsiveSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        title="More sections"
        description="Clinic operations, reports, and settings"
      >
        <div className="flex flex-col gap-2">
          {PHONE_MORE_ITEMS.map((item) => {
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
        </div>
      </ResponsiveSheet>

      {/* Global Search Sheet */}
      <ResponsiveSheet
        open={searchOpen}
        onOpenChange={setSearchOpen}
        desktopMode="dialog"
        title="Quick search"
        description="Find patients, appointments, or invoices (coming in Phase 2)."
      >
        <p className="text-sm text-[var(--color-text-secondary)]">
          Global predictive search across patient names, phone numbers, and chart IDs will be
          enabled once the Patient module is added in Phase 2.
        </p>
      </ResponsiveSheet>
    </div>
  );
}
