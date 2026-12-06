'use client';

import * as React from 'react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  cn,
} from '@dental-crm/ui';
import { BarChart3, Table as TableIcon } from 'lucide-react';

interface ChartCardProps {
  title: string;
  insight: string;
  children: React.ReactNode;
  table: React.ReactNode;
  actions?: React.ReactNode;
  empty?: boolean;
  emptyText?: string;
}

/**
 * Wraps an analytics visualization with a toggleable accessible data table view
 * so every chart has a keyboard-friendly tabular alternative.
 */
export function ChartCard({
  title,
  insight,
  children,
  table,
  actions,
  empty = false,
  emptyText = 'No data recorded in the selected period.',
}: ChartCardProps) {
  const [mode, setMode] = React.useState<'chart' | 'table'>('chart');

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{insight}</CardDescription>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 print:hidden">
          {actions}
          <div
            role="group"
            aria-label={`${title} view mode`}
            className="inline-flex rounded-[var(--radius-control)] border border-[var(--color-border)] p-0.5 bg-[var(--color-bg)]"
          >
            <Button
              type="button"
              size="sm"
              variant={mode === 'chart' ? 'secondary' : 'ghost'}
              className="h-8 px-2.5 text-xs"
              aria-pressed={mode === 'chart'}
              onClick={() => setMode('chart')}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chart</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'table' ? 'secondary' : 'ghost'}
              className="h-8 px-2.5 text-xs"
              aria-pressed={mode === 'table'}
              onClick={() => setMode('table')}
            >
              <TableIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Table</span>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="py-6 text-sm text-center text-[var(--color-text-secondary)]">{emptyText}</p>
        ) : (
          <>
            <div className={cn(mode === 'table' && 'hidden print:block')}>{children}</div>
            <div className={cn(mode === 'chart' && 'sr-only print:not-sr-only print:mt-4')}>
              {table}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export interface HorizontalBarItem {
  key: string;
  label: string;
  secondaryLabel?: string;
  value: number;
  formattedValue: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
}

const TONE_BAR_CLASS: Record<NonNullable<HorizontalBarItem['tone']>, string> = {
  primary: 'bg-[var(--color-primary)]',
  success: 'bg-emerald-600 dark:bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-[var(--color-danger)]',
  neutral: 'bg-slate-400 dark:bg-slate-500',
};

export function HorizontalBarList({ items }: { items: HorizontalBarItem[] }) {
  const maxVal = items.reduce((m, item) => Math.max(m, Math.abs(item.value)), 0);

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const pct = maxVal > 0 ? Math.max(2, Math.round((Math.abs(item.value) / maxVal) * 100)) : 0;
        const barClass = TONE_BAR_CLASS[item.tone ?? 'primary'];
        return (
          <div key={item.key} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--color-text-primary)] truncate">
                {item.label}
                {item.secondaryLabel ? (
                  <span className="ml-1.5 font-normal text-[var(--color-text-secondary)]">
                    {item.secondaryLabel}
                  </span>
                ) : null}
              </span>
              <span className="font-semibold tabular-nums text-[var(--color-text-primary)] shrink-0">
                {item.formattedValue}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[var(--color-surface-subtle)] overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all', barClass)}
                style={{ width: `${item.value === 0 ? 0 : pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
