'use client';

import * as React from 'react';
import {
  type AuthSuccessResponse,
  type AuthUser,
  type ClinicProfile,
  type Permission,
} from '@dental-crm/shared';
import { usePathname, useRouter } from 'next/navigation';
import { authApi, refreshAuthSession, registerAuthSyncHandler, setAccessToken } from './api';

export const PUBLIC_AUTH_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/portal',
];

export function isPublicAuthPath(pathname: string): boolean {
  return PUBLIC_AUTH_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  clinic: ClinicProfile | null;
  permissions: readonly Permission[];
  can: (permission: Permission) => boolean;
  applyAuthSuccess: (data: AuthSuccessResponse) => void;
  refreshMe: () => Promise<void>;
  updateClinicState: (nextClinic: ClinicProfile) => void;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [status, setStatus] = React.useState<AuthStatus>('loading');
  const [user, setUser] = React.useState<AuthUser | null>(null);
  const [clinic, setClinic] = React.useState<ClinicProfile | null>(null);
  const [permissions, setPermissions] = React.useState<readonly Permission[]>([]);

  const applyAuthSuccess = React.useCallback((data: AuthSuccessResponse | null) => {
    if (!data) {
      setAccessToken(null);
      setUser(null);
      setClinic(null);
      setPermissions([]);
      setStatus('unauthenticated');
      return;
    }
    setAccessToken(data.accessToken);
    setUser(data.user);
    setClinic(data.clinic);
    setPermissions(data.permissions);
    setStatus('authenticated');
  }, []);

  React.useEffect(() => {
    registerAuthSyncHandler(applyAuthSuccess);
  }, [applyAuthSuccess]);

  React.useEffect(() => {
    let active = true;
    (async () => {
      const refreshed = await refreshAuthSession();
      if (!active) return;
      applyAuthSuccess(refreshed);
    })();
    return () => {
      active = false;
    };
  }, [applyAuthSuccess]);

  React.useEffect(() => {
    if (status === 'loading') return;
    const onAuthRoute = isPublicAuthPath(pathname);

    if (status === 'unauthenticated' && !onAuthRoute) {
      const nextParam = pathname && pathname !== '/' ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${nextParam}`);
    } else if (status === 'authenticated' && onAuthRoute) {
      router.replace('/');
    }
  }, [status, pathname, router]);

  const refreshMe = React.useCallback(async () => {
    const me = await authApi.me();
    setUser(me.user);
    setClinic(me.clinic);
    setPermissions(me.permissions);
  }, []);

  const updateClinicState = React.useCallback((nextClinic: ClinicProfile) => {
    setClinic(nextClinic);
  }, []);

  const logout = React.useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear client session even if server session was already revoked.
    }
    applyAuthSuccess(null);
    router.replace('/login');
  }, [applyAuthSuccess, router]);

  const logoutAll = React.useCallback(async () => {
    try {
      await authApi.logoutAll();
    } catch {
      // Ignore already-revoked state.
    }
    applyAuthSuccess(null);
    router.replace('/login');
  }, [applyAuthSuccess, router]);

  const can = React.useCallback(
    (permission: Permission) => permissions.includes(permission),
    [permissions],
  );

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        clinic,
        permissions,
        can,
        applyAuthSuccess,
        refreshMe,
        updateClinicState,
        logout,
        logoutAll,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
