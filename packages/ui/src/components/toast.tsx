'use client';

import * as React from 'react';
import * as RadixToast from '@radix-ui/react-toast';
import { X } from 'lucide-react';
import { cn } from '../utils/cn';
import { Button } from './button';

export type ToastTone = 'default' | 'success' | 'danger';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: ToastTone;
  undoLabel?: string;
  onUndo?: () => void;
}

interface ToastContextValue {
  toast: (msg: Omit<ToastMessage, 'id'>) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastMessage[]>([]);

  const toast = React.useCallback((msg: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setItems((prev) => [...prev.slice(-3), { ...msg, id }]);
  }, []);

  const remove = React.useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      <RadixToast.Provider swipeDirection="right" duration={5000}>
        {children}
        {items.map((item) => (
          <RadixToast.Root
            key={item.id}
            open
            onOpenChange={(open) => {
              if (!open) remove(item.id);
            }}
            className={cn(
              'flex items-center justify-between gap-3 rounded-[var(--radius-card)] border px-4 py-3 shadow-[var(--shadow-overlay)]',
              'bg-[var(--color-surface)] text-[var(--color-text-primary)] border-[var(--color-border)]',
              item.tone === 'success' && 'border-[var(--color-success)]',
              item.tone === 'danger' && 'border-[var(--color-danger)]',
            )}
          >
            <div className="space-y-0.5 text-sm">
              <RadixToast.Title className="font-medium">{item.title}</RadixToast.Title>
              {item.description ? (
                <RadixToast.Description className="text-[var(--color-text-secondary)]">
                  {item.description}
                </RadixToast.Description>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {item.onUndo ? (
                <RadixToast.Action altText={item.undoLabel ?? 'Undo'} asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      item.onUndo?.();
                      remove(item.id);
                    }}
                  >
                    {item.undoLabel ?? 'Undo'}
                  </Button>
                </RadixToast.Action>
              ) : null}
              <RadixToast.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Dismiss notification">
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </RadixToast.Close>
            </div>
          </RadixToast.Root>
        ))}
        <RadixToast.Viewport className="fixed bottom-20 md:bottom-5 right-4 z-[60] flex max-w-sm flex-col gap-2 outline-none" />
      </RadixToast.Provider>
    </ToastContext.Provider>
  );
}
