import * as React from 'react';
import { cn } from '../utils/cn';
import { Card } from './card';

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  /** Hide column on tablet (show only on lg+) if true */
  desktopOnly?: boolean;
  render: (row: T) => React.ReactNode;
}

export interface ResponsiveTableProps<T> {
  data: readonly T[];
  columns: readonly TableColumn<T>[];
  getRowKey: (row: T) => string;
  renderMobileCard: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  caption?: string;
  emptyState?: React.ReactNode;
  className?: string;
}

export function ResponsiveTable<T>({
  data,
  columns,
  getRowKey,
  renderMobileCard,
  onRowClick,
  caption,
  emptyState,
  className,
}: ResponsiveTableProps<T>) {
  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div className={cn('w-full', className)}>
      {/* Phone view: stacked cards */}
      <div className="flex flex-col gap-3 md:hidden" role="list" aria-label={caption}>
        {data.map((row) => {
          const key = getRowKey(row);
          return (
            <Card
              key={key}
              role="listitem"
              tabIndex={onRowClick ? 0 : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onRowClick(row);
                      }
                    }
                  : undefined
              }
              className={cn(
                'p-4',
                onRowClick &&
                  'cursor-pointer hover:border-[var(--color-primary)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]',
              )}
            >
              {renderMobileCard(row)}
            </Card>
          );
        })}
      </div>

      {/* Tablet & Desktop view: semantic table */}
      <div className="hidden md:block overflow-x-auto rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)]">
        <table className="w-full border-collapse text-left text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="sticky top-0 bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    'px-4 py-3 font-medium border-b border-[var(--color-border)]',
                    col.align === 'right' && 'text-right',
                    col.desktopOnly && 'hidden lg:table-cell',
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {data.map((row) => {
              const key = getRowKey(row);
              return (
                <tr
                  key={key}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    'transition-colors',
                    onRowClick &&
                      'cursor-pointer hover:bg-[var(--color-surface-subtle)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-focus-ring)]',
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        'px-4 py-3.5 text-[var(--color-text-primary)]',
                        col.align === 'right' && 'text-right tabular-nums',
                        col.desktopOnly && 'hidden lg:table-cell',
                      )}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
