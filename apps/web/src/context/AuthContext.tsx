'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import {
  apiClient,
  initAuthToken,
  saveAuthToken,
  clearAuthToken,
  getActiveOrgId,
  setActiveOrgId,
} from '../lib/api';
import { cookieAuthEnabled } from '../lib/auth-cookies';
import { errorMessage } from '../lib/errors';
import { AuthUser, ApiOrganization } from '@loadify/types';

export type UserOrganization = ApiOrganization;

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  activeOrg: UserOrganization | null;
  organizations: UserOrganization[];
  isLoading: boolean;
  login: (emailOrPhone: string, password: string) => Promise<boolean>;
  signup: (payload: {
    phone: string;
    email: string;
    password: string;
    companyName: string;
    taxId?: string;
  }) => Promise<boolean>;
  logout: () => void;
  switchOrg: (orgId: string) => void;
  createOrg: (name: string, taxId?: string) => Promise<UserOrganization | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Identity, organizations and roles always come from the server; nothing is invented client-side. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [organizations, setOrganizations] = useState<UserOrganization[]>([]);
  const [activeOrg, setActiveOrg] = useState<UserOrganization | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const resetSession = useCallback(() => {
    clearAuthToken();
    setUser(null);
    setToken(null);
    setActiveOrg(null);
    setOrganizations([]);
  }, []);

  const loadOrganizations = useCallback(async (preferredId?: string | null): Promise<UserOrganization[]> => {
    try {
      const orgs = await apiClient.listOrganizations();
      setOrganizations(orgs);
      const chosen = orgs.find((o) => o.id === preferredId) ?? orgs.find((o) => o.id === getActiveOrgId()) ?? orgs[0] ?? null;
      setActiveOrg(chosen);
      if (chosen) setActiveOrgId(chosen.id);
      return orgs;
    } catch (err) {
      console.warn('Failed to load organizations:', err);
      setOrganizations([]);
      setActiveOrg(null);
      return [];
    }
  }, []);

  // Restore the session from the server (bearer token from storage, or the httpOnly cookie).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const savedToken = initAuthToken();
      if (!savedToken && !cookieAuthEnabled()) {
        if (!cancelled) setIsLoading(false);
        return;
      }
      try {
        const me = await apiClient.getMe();
        if (cancelled) return;
        setUser(me);
        setToken(savedToken);
        await loadOrganizations();
      } catch {
        if (!cancelled) resetSession();
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadOrganizations, resetSession]);

  const establishSession = useCallback(
    async (res: { access_token?: string; user?: AuthUser }) => {
      if (!res?.user) return false;
      // In cookie mode the API sends no tokens in the body; saveAuthToken is a no-op there.
      if (res.access_token) {
        saveAuthToken(res.access_token);
        setToken(res.access_token);
      }
      setUser(res.user);
      return true;
    },
    [],
  );

  const login = async (emailOrPhone: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      const res = await apiClient.login(emailOrPhone, password);
      if (!(await establishSession(res))) throw new Error('Invalid credentials');
      await loadOrganizations();
      return true;
    } catch (err: unknown) {
      const msg = errorMessage(err, 'Invalid credentials');
      console.error('Login failed:', msg);
      throw new Error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const signup = async (payload: {
    phone: string;
    email: string;
    password: string;
    companyName: string;
    taxId?: string;
  }): Promise<boolean> => {
    setIsLoading(true);
    try {
      const res = await apiClient.register({
        mobile: payload.phone,
        password: payload.password,
        role: 'USER',
        firstName: payload.companyName,
      });
      if (!(await establishSession(res))) throw new Error('Registration failed');

      let createdId: string | undefined;
      try {
        createdId = (await apiClient.createOrganization(payload.companyName, payload.taxId))?.id;
      } catch (err) {
        // The account exists; the user can create the organization again later. Never fabricate one locally.
        console.warn('Account created but organization setup failed:', err);
      }
      await loadOrganizations(createdId);
      return true;
    } catch (err: unknown) {
      const msg = errorMessage(err, 'Registration failed');
      console.error('Signup failed:', msg);
      throw new Error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    // Revoke the server session (also clears auth cookies); local state is reset regardless of the outcome.
    apiClient.logout().catch(() => undefined);
    resetSession();
  };

  const switchOrg = (orgId: string) => {
    const selected = organizations.find((o) => o.id === orgId);
    if (selected) {
      setActiveOrg(selected);
      setActiveOrgId(selected.id);
    }
  };

  const createOrg = async (name: string, taxId?: string): Promise<UserOrganization | null> => {
    try {
      const created = await apiClient.createOrganization(name, taxId);
      const orgs = await loadOrganizations(created?.id);
      return orgs.find((o) => o.id === created?.id) ?? null;
    } catch (err) {
      console.error('Failed to create organization:', err);
      return null;
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, token, activeOrg, organizations, isLoading, login, signup, logout, switchOrg, createOrg }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
