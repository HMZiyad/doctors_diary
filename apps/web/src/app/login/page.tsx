'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  loginSchema,
  verify2faSchema,
  type LoginInput,
  type Verify2faInput,
} from '@dental-crm/shared';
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
  useToast,
} from '@dental-crm/ui';
import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { ApiClientError, authApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface ClinicChoice {
  slug: string;
  name: string;
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { applyAuthSuccess } = useAuth();
  const { toast } = useToast();

  const [serverError, setServerError] = React.useState<string | null>(null);
  const [clinicChoices, setClinicChoices] = React.useState<ClinicChoice[]>([]);
  const [challengeState, setChallengeState] = React.useState<{
    challengeToken: string;
    name: string;
    email: string;
  } | null>(null);

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', clinicSlug: '' },
  });

  const twoFactorForm = useForm<Verify2faInput>({
    resolver: zodResolver(verify2faSchema),
    defaultValues: { challengeToken: '', code: '' },
  });

  const nextUrl = searchParams.get('next');
  const safeNext = nextUrl && nextUrl.startsWith('/') && !nextUrl.startsWith('//') ? nextUrl : '/';

  const onSubmitLogin = async (values: LoginInput) => {
    setServerError(null);
    try {
      const payload: LoginInput = {
        email: values.email,
        password: values.password,
        ...(values.clinicSlug?.trim() ? { clinicSlug: values.clinicSlug.trim() } : {}),
      };
      const result = await authApi.login(payload);
      if (result.requiresTwoFactor) {
        setChallengeState({
          challengeToken: result.challengeToken,
          name: result.user.name,
          email: result.user.email,
        });
        twoFactorForm.reset({ challengeToken: result.challengeToken, code: '' });
        return;
      }

      applyAuthSuccess(result);
      toast({ title: `Welcome back, ${result.user.name}`, tone: 'success' });
      router.replace(safeNext);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'CLINIC_SELECTION_REQUIRED') {
        const choices = Array.isArray(err.details) ? (err.details as ClinicChoice[]) : [];
        setClinicChoices(choices);
        setServerError(err.message);
        return;
      }
      setServerError(
        err instanceof Error ? err.message : 'Unable to sign in right now. Please try again.',
      );
    }
  };

  const onSubmit2fa = async (values: Verify2faInput) => {
    setServerError(null);
    try {
      const result = await authApi.verify2fa(values);
      applyAuthSuccess(result);
      toast({ title: `Welcome back, ${result.user.name}`, tone: 'success' });
      router.replace(safeNext);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Invalid verification code.');
    }
  };

  if (challengeState) {
    return (
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center gap-2 text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              Two-factor verification
            </span>
          </div>
          <CardTitle>Verify your identity</CardTitle>
          <CardDescription>
            Enter the 6-digit code from your authenticator app for {challengeState.email}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={twoFactorForm.handleSubmit(onSubmit2fa)} className="space-y-4" noValidate>
            {serverError ? <AlertBanner tone="danger">{serverError}</AlertBanner> : null}

            <FormField
              id="totp-code"
              label="Authenticator code"
              required
              error={twoFactorForm.formState.errors.code?.message}
            >
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                maxLength={6}
                {...twoFactorForm.register('code')}
              />
            </FormField>

            <div className="flex flex-col gap-2 pt-1">
              <Button type="submit" loading={twoFactorForm.formState.isSubmitting}>
                Verify and sign in
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setChallengeState(null);
                  setServerError(null);
                }}
              >
                Back to password sign-in
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-2">
        <div className="flex items-center gap-2.5">
          <span
            className="h-9 w-9 rounded-[var(--radius-control)] bg-[var(--color-primary-dark)] dark:bg-[var(--color-primary)] text-white dark:text-[#0b1820] flex items-center justify-center font-bold"
            aria-hidden="true"
          >
            D
          </span>
          <span className="text-sm font-semibold text-[var(--color-text-secondary)]">
            Dental CRM
          </span>
        </div>
        <CardTitle>Sign in to your clinic</CardTitle>
        <CardDescription>
          Calm, fast workspace for chairside care, scheduling, and billing.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={loginForm.handleSubmit(onSubmitLogin)} className="space-y-4" noValidate>
          {serverError ? <AlertBanner tone="danger">{serverError}</AlertBanner> : null}

          <FormField
            id="login-email"
            label="Email address"
            required
            error={loginForm.formState.errors.email?.message}
          >
            <Input
              type="email"
              autoComplete="email"
              placeholder="dr.rahim@smilecare.local"
              {...loginForm.register('email')}
            />
          </FormField>

          <FormField
            id="login-password"
            label="Password"
            required
            error={loginForm.formState.errors.password?.message}
          >
            <Input
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              {...loginForm.register('password')}
            />
          </FormField>

          {clinicChoices.length > 0 ? (
            <FormField
              id="login-clinic-slug"
              label="Clinic"
              required
              helpText="Choose which clinic workspace you want to open."
              error={loginForm.formState.errors.clinicSlug?.message}
            >
              <select
                className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]"
                {...loginForm.register('clinicSlug')}
              >
                <option value="">Select your clinic…</option>
                {clinicChoices.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name} ({c.slug})
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}

          <div className="flex items-center justify-end">
            <Link
              href="/forgot-password"
              className="text-sm font-medium text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] hover:underline min-h-[44px] inline-flex items-center"
            >
              Forgot password?
            </Link>
          </div>

          <Button type="submit" className="w-full" loading={loginForm.formState.isSubmitting}>
            Sign in
          </Button>

          <p className="text-center text-sm text-[var(--color-text-secondary)] pt-2">
            Setting up a new practice?{' '}
            <Link
              href="/register"
              className="font-medium text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] hover:underline"
            >
              Create your clinic
            </Link>
          </p>

          <div className="border-t border-[var(--color-border)] pt-3 text-center">
            <Link
              href="/portal"
              className="text-sm font-medium text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] hover:underline"
            >
              Are you a patient? Open Patient Portal →
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <Card className="w-full max-w-md p-6 text-sm text-[var(--color-text-secondary)]">
          Loading sign-in…
        </Card>
      }
    >
      <LoginFormContent />
    </React.Suspense>
  );
}
