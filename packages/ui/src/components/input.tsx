import * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '../utils/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, hasError = false, ...props }, ref) => {
    return (
      <input
        ref={ref}
        aria-invalid={hasError || undefined}
        className={cn(
          'w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)]',
          'bg-[var(--color-surface)] text-[var(--color-text-primary)]',
          'border border-[var(--color-border)] placeholder:text-[var(--color-text-secondary)]',
          'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--color-focus-ring)]',
          'disabled:cursor-not-allowed disabled:opacity-60',
          hasError && 'border-[var(--color-danger)] focus-visible:outline-[var(--color-danger)]',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  helpText?: string;
  error?: string;
  children: React.ReactElement<{
    id?: string;
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
  }>;
  className?: string;
}

export function FormField({
  id,
  label,
  required,
  helpText,
  error,
  children,
  className,
}: FormFieldProps) {
  const helpId = helpText && !error ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = errorId ?? helpId;

  const enhancedChild = React.cloneElement(children, {
    id,
    'aria-describedby': describedBy,
    'aria-invalid': Boolean(error) || undefined,
  });

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label
        htmlFor={id}
        className="text-sm font-medium text-[var(--color-text-primary)] flex items-center gap-1"
      >
        <span>{label}</span>
        {required ? (
          <span aria-hidden="true" className="text-[var(--color-danger-text)]">
            *
          </span>
        ) : null}
      </label>
      {enhancedChild}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-sm text-[var(--color-danger-text)] flex items-center gap-1.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helpText ? (
        <p id={helpId} className="text-sm text-[var(--color-text-secondary)]">
          {helpText}
        </p>
      ) : null}
    </div>
  );
}
