'use client';

import * as React from 'react';
import type { AuthSessionItem, AuthUser, TwoFactorSetupResponse } from '@dental-crm/shared';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  ResponsiveTable,
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import { LogOut, ShieldCheck, ShieldOff } from 'lucide-react';
import { authApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function SecurityTab({ user }: { user: AuthUser }) {
  const { toast } = useToast();
  const { refreshMe, logoutAll } = useAuth();

  const [setupData, setSetupData] = React.useState<TwoFactorSetupResponse | null>(null);
  const [enableCode, setEnableCode] = React.useState('');
  const [disablePassword, setDisablePassword] = React.useState('');
  const [disableCode, setDisableCode] = React.useState('');
  const [twoFactorError, setTwoFactorError] = React.useState<string | null>(null);
  const [twoFactorBusy, setTwoFactorBusy] = React.useState(false);

  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [passwordError, setPasswordError] = React.useState<string | null>(null);
  const [passwordBusy, setPasswordBusy] = React.useState(false);

  const [sessions, setSessions] = React.useState<AuthSessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = React.useState(true);

  const loadSessions = React.useCallback(async () => {
    setSessionsLoading(true);
    try {
      const list = await authApi.listSessions();
      setSessions(list);
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const start2faSetup = async () => {
    setTwoFactorError(null);
    setTwoFactorBusy(true);
    try {
      const res = await authApi.setup2fa();
      setSetupData(res);
    } catch (err) {
      setTwoFactorError(err instanceof Error ? err.message : 'Unable to start 2FA setup.');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleEnable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFactorError(null);
    setTwoFactorBusy(true);
    try {
      await authApi.enable2fa({ code: enableCode.trim() });
      setSetupData(null);
      setEnableCode('');
      await refreshMe();
      toast({ title: 'Two-factor authentication enabled', tone: 'success' });
    } catch (err) {
      setTwoFactorError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFactorError(null);
    setTwoFactorBusy(true);
    try {
      await authApi.disable2fa({ password: disablePassword, code: disableCode.trim() });
      setDisablePassword('');
      setDisableCode('');
      await refreshMe();
      toast({ title: 'Two-factor authentication disabled' });
    } catch (err) {
      setTwoFactorError(err instanceof Error ? err.message : 'Could not disable 2FA.');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordBusy(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast({
        title: 'Password updated',
        description: 'Other active devices have been signed out.',
        tone: 'success',
      });
      await loadSessions();
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleRevokeSession = async (id: string) => {
    try {
      await authApi.revokeSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      toast({ title: 'Session signed out' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to revoke session',
        tone: 'danger',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* 2FA */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Two-Factor Authentication (TOTP)</CardTitle>
            <CardDescription>
              Protect your account with an authenticator app code at sign-in.
            </CardDescription>
          </div>
          <Badge tone={user.totpEnabled ? 'success' : 'neutral'}>
            {user.totpEnabled ? 'Enabled' : 'Not enabled'}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {twoFactorError ? <AlertBanner tone="danger">{twoFactorError}</AlertBanner> : null}

          {!user.totpEnabled ? (
            setupData ? (
              <form onSubmit={handleEnable2fa} className="space-y-4" noValidate>
                <div className="flex flex-col sm:flex-row items-start gap-4">
                  <img
                    src={setupData.qrDataUrl}
                    alt="Scan this QR code with your authenticator app"
                    className="h-44 w-44 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-white p-2"
                  />
                  <div className="space-y-2 text-sm">
                    <p className="text-[var(--color-text-primary)] font-medium">
                      1. Scan this QR code in Google Authenticator, 1Password, or Authy.
                    </p>
                    <p className="text-[var(--color-text-secondary)]">
                      Or enter this setup key manually:
                    </p>
                    <code className="inline-block rounded bg-[var(--color-surface-subtle)] px-2.5 py-1 text-xs font-mono">
                      {setupData.secret}
                    </code>
                  </div>
                </div>

                <FormField id="enable-2fa-code" label="2. Enter the 6-digit code" required>
                  <Input
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="123456"
                    value={enableCode}
                    onChange={(e) => setEnableCode(e.target.value)}
                    className="max-w-xs"
                  />
                </FormField>

                <div className="flex gap-2">
                  <Button type="submit" loading={twoFactorBusy}>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Enable 2FA
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setSetupData(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <Button loading={twoFactorBusy} onClick={() => void start2faSetup()}>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Set up two-factor authentication
              </Button>
            )
          ) : (
            <form onSubmit={handleDisable2fa} className="space-y-4 max-w-md" noValidate>
              <FormField id="disable-2fa-pw" label="Current password" required>
                <Input
                  type="password"
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                />
              </FormField>
              <FormField id="disable-2fa-code" label="Current 6-digit authenticator code" required>
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                />
              </FormField>
              <Button type="submit" variant="danger" loading={twoFactorBusy}>
                <ShieldOff className="h-4 w-4" aria-hidden="true" />
                Disable 2FA
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Change password */}
      <Card>
        <CardHeader>
          <CardTitle>Change Password</CardTitle>
          <CardDescription>
            Updating your password automatically signs out your other active sessions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4 max-w-md" noValidate>
            {passwordError ? <AlertBanner tone="danger">{passwordError}</AlertBanner> : null}

            <FormField id="sec-current-pw" label="Current password" required>
              <Input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </FormField>

            <FormField
              id="sec-new-pw"
              label="New password"
              required
              helpText="8+ chars with letters and at least 1 number"
            >
              <Input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </FormField>

            <Button type="submit" loading={passwordBusy}>
              Update password
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Active sessions */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Active Sessions</CardTitle>
            <CardDescription>Devices currently signed in to your account.</CardDescription>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void logoutAll()}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out all devices
          </Button>
        </CardHeader>
        <CardContent>
          {sessionsLoading ? (
            <SkeletonCard />
          ) : (
            <ResponsiveTable
              data={sessions}
              getRowKey={(s) => s.id}
              caption="Active login sessions"
              columns={[
                {
                  key: 'device',
                  header: 'Device',
                  render: (s) => (
                    <div className="space-y-0.5">
                      <div className="font-medium text-[var(--color-text-primary)] truncate max-w-sm">
                        {s.userAgent ?? 'Unknown browser'}
                      </div>
                      <div className="text-xs text-[var(--color-text-secondary)]">
                        IP: {s.ip ?? '—'}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'lastUsed',
                  header: 'Last active',
                  render: (s) => (
                    <div className="flex items-center gap-2">
                      <span>{new Date(s.lastUsedAt).toLocaleString()}</span>
                      {s.isCurrent ? <Badge tone="success">Current</Badge> : null}
                    </div>
                  ),
                },
                {
                  key: 'action',
                  header: 'Action',
                  align: 'right',
                  render: (s) =>
                    s.isCurrent ? (
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        This device
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleRevokeSession(s.id)}
                      >
                        Revoke
                      </Button>
                    ),
                },
              ]}
              renderMobileCard={(s) => (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate">
                      {s.userAgent ?? 'Unknown device'}
                    </span>
                    {s.isCurrent ? <Badge tone="success">Current</Badge> : null}
                  </div>
                  <div className="text-xs text-[var(--color-text-secondary)]">
                    IP: {s.ip ?? '—'} · {new Date(s.lastUsedAt).toLocaleString()}
                  </div>
                  {!s.isCurrent ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleRevokeSession(s.id)}
                    >
                      Revoke session
                    </Button>
                  ) : null}
                </div>
              )}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
