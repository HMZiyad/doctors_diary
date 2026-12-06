'use client';

import * as React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../utils/cn';
import { Button } from './button';

export interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  desktopMode?: 'drawer' | 'dialog';
  size?: 'md' | 'lg';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  desktopMode = 'drawer',
  size = 'md',
  children,
  footer,
}: ResponsiveSheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
        <Dialog.Content
          className={cn(
            'fixed z-50 flex flex-col bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-overlay)]',
            'focus:outline-none border border-[var(--color-border)]',
            // Phone: bottom sheet
            'inset-x-0 bottom-0 max-h-[90dvh] rounded-t-[var(--radius-sheet)] pb-[env(safe-area-inset-bottom)]',
            // Tablet & Desktop: side drawer or centered dialog
            desktopMode === 'drawer'
              ? cn(
                  'md:inset-y-0 md:right-0 md:left-auto md:bottom-0 md:w-full md:max-h-none md:rounded-t-none md:rounded-l-[var(--radius-sheet)]',
                  size === 'lg' ? 'md:max-w-2xl' : 'md:max-w-md',
                )
              : cn(
                  'md:inset-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-full md:max-h-[85vh] md:rounded-[var(--radius-sheet)]',
                  size === 'lg' ? 'md:max-w-2xl' : 'md:max-w-lg',
                ),
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border)] p-4 md:p-5">
            <div className="space-y-1">
              <Dialog.Title className="text-lg font-semibold leading-tight">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="text-sm text-[var(--color-text-secondary)]">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close panel">
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto p-4 md:p-5">{children}</div>
          {footer ? (
            <div className="border-t border-[var(--color-border)] p-4 md:p-5 flex items-center justify-end gap-3">
              {footer}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
