'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { resetPasswordSchema, type ResetPasswordInput } from '@dental-crm/shared';
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
} from '@dental-crm/ui';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { authApi } from '@/lib/api';

function ResetPasswordFormContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [doneMessage, setDoneMessage] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, newPassword: '' },
  });

  React.useEffect(() => {
    form.setValue('token', token);
  }, [token, form]);

  const onSubmit = async (values: ResetPasswordInput) => {
    setErrorMsg(null);
    try {
      const res = await authApi.resetPassword(values);
      setDoneMessage(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset password.');
    }
  };

  if (!token) {
    return (
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Invalid reset link</CardTitle>
          <CardDescription>
            This password reset link is missing a token or has expired.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link href="/forgot-password">Request a new reset link</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Choose a new password</CardTitle>
        <CardDescription>Use at least 8 characters including letters and numbers.</CardDescription>
      </CardHeader>
      <CardContent>
        {doneMessage ? (
          <div className="space-y-4">
            <AlertBanner tone="info">{doneMessage}</AlertBanner>
            <Button asChild className="w-full">
              <Link href="/login">Sign in</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

            <FormField
              id="reset-new-password"
              label="New password"
              required
              error={form.formState.errors.newPassword?.message}
            >
              <Input
                type="password"
                autoComplete="new-password"
                placeholder="Enter a new password"
                {...form.register('newPassword')}
              />
            </FormField>

            <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
              Save new password
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <React.Suspense
      fallback={
        <Card className="w-full max-w-md p-6 text-sm text-[var(--color-text-secondary)]">
          Loading…
        </Card>
      }
    >
      <ResetPasswordFormContent />
    </React.Suspense>
  );
}
