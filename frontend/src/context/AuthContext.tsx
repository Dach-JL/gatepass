import { Role } from '@gatepass/shared';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerTokenRefreshHandler } from '../api/client';
import { authApi, usersApi, type UserProfile } from '../api/endpoints';
import {
  clearRefreshToken,
  getRefreshToken,
  saveRefreshToken,
} from '../storage/secure-token-store';
import { queryCache } from '../storage/query-cache';

export type WorkspaceMode = 'ATTENDEE' | 'ORGANIZER' | 'STAFF';

interface AuthContextValue {
  user: UserProfile | null;
  accessToken: string | null;
  bootstrapping: boolean;
  activeWorkspace: WorkspaceMode;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: {
    email: string;
    password: string;
    displayName: string;
    phone?: string;
    registerAsOrganizer?: boolean;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  patchUserOptimistic: (patch: Partial<UserProfile>) => void;
  switchWorkspace: (workspace: WorkspaceMode) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceMode>('ATTENDEE');

  const tryRefreshSession = useCallback(async (): Promise<string | null> => {
    const storedRefresh = await getRefreshToken();
    if (!storedRefresh) {
      return null;
    }
    try {
      const session = await authApi.refresh(storedRefresh);
      await saveRefreshToken(session.refreshToken);
      setAccessToken(session.accessToken);
      setUser(session.user);
      return session.accessToken;
    } catch {
      await clearRefreshToken();
      setAccessToken(null);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    registerTokenRefreshHandler(tryRefreshSession);
    return () => registerTokenRefreshHandler(null);
  }, [tryRefreshSession]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await tryRefreshSession();
      if (mounted) {
        setBootstrapping(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [tryRefreshSession]);

  const signIn = useCallback(async (email: string, password: string) => {
    const session = await authApi.login({ email, password });
    queryCache.clear();
    await saveRefreshToken(session.refreshToken);
    setAccessToken(session.accessToken);
    setUser(session.user);
    setActiveWorkspace('ATTENDEE');
  }, []);

  const signUp = useCallback(
    async (input: {
      email: string;
      password: string;
      displayName: string;
      phone?: string;
      registerAsOrganizer?: boolean;
    }) => {
      const session = await authApi.register(input);
      queryCache.clear();
      await saveRefreshToken(session.refreshToken);
      setAccessToken(session.accessToken);
      setUser(session.user);
      setActiveWorkspace('ATTENDEE');
    },
    [],
  );

  const signOut = useCallback(async () => {
    const storedRefresh = await getRefreshToken();
    queryCache.clear();
    await clearRefreshToken();
    setAccessToken(null);
    setUser(null);
    setActiveWorkspace('ATTENDEE');
    if (storedRefresh) {
      try {
        await authApi.logout(storedRefresh);
      } catch {
        // Proceed with local session teardown even if offline
      }
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!accessToken) return;
    const profile = await usersApi.getMe(accessToken);
    setUser(profile);
  }, [accessToken]);

  const patchUserOptimistic = useCallback((patch: Partial<UserProfile>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const switchWorkspace = useCallback(
    (workspace: WorkspaceMode) => {
      if (!user) return;
      if (
        workspace === 'ORGANIZER' &&
        !user.roles.includes(Role.ORGANIZER) &&
        !user.roles.includes(Role.ADMIN)
      ) {
        return;
      }
      if (
        workspace === 'STAFF' &&
        !user.roles.includes(Role.STAFF) &&
        !user.roles.includes(Role.ADMIN)
      ) {
        return;
      }
      setActiveWorkspace(workspace);
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        bootstrapping,
        activeWorkspace,
        signIn,
        signUp,
        signOut,
        refreshProfile,
        patchUserOptimistic,
        switchWorkspace,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
