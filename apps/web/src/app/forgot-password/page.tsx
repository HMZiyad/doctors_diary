'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@dental-crm/shared';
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
import { useForm } from 'react-hook-form';
import { authApi } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [sentMessage, setSentMessage] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotPasswordInput) => {
    setErrorMsg(null);
    try {
      const res = await authApi.forgotPassword(values);
      setSentMessage(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send reset link.');
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Reset your password</CardTitle>
        <CardDescription>
          Enter your email and we&apos;ll send you a link to set a new password.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {sentMessage ? (
          <div className="space-y-4">
            <AlertBanner tone="info">{sentMessage}</AlertBanner>
            <Button asChild variant="secondary" className="w-full">
              <Link href="/login">Back to sign in</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

            <FormField
              id="forgot-email"
              label="Email address"
              required
              error={form.formState.errors.email?.message}
            >
              <Input
                type="email"
                autoComplete="email"
                placeholder="you@clinic.com"
                {...form.register('email')}
              />
            </FormField>

            <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
              Send reset link
            </Button>

            <div className="text-center">
              <Link
                href="/login"
                className="text-sm font-medium text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] hover:underline"
              >
                Back to sign in
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
