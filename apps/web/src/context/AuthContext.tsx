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
import { AuthUser } from '@loadify/types';

export interface UserOrganization {
  id: string;
  name: string;
  taxId?: string;
  role: 'ADMIN' | 'DISPATCHER' | 'BILLING' | 'MEMBER';
}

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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [organizations, setOrganizations] = useState<UserOrganization[]>([]);
  const [activeOrg, setActiveOrg] = useState<UserOrganization | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchCurrentUser = useCallback((authToken: string) => {
    try {
      apiClient.setAuthToken(authToken);
      setToken(authToken);
      const savedUserStr = typeof window !== 'undefined' ? localStorage.getItem('loadify_auth_user') : null;
      if (savedUserStr) {
        setUser(JSON.parse(savedUserStr));
      } else {
        setUser({
          id: 'usr-corp-01',
          mobile: '+923001234567',
          role: 'USER',
          firstName: 'Corporate',
          lastName: 'Shipper',
        });
      }

      // Load user's organizations
      const savedOrgId = getActiveOrgId();
      const initialOrgs: UserOrganization[] = [
        {
          id: savedOrgId || 'org-main-001',
          name: 'Apex Logistics Pakistan',
          taxId: 'NTN-7489201-4',
          role: 'ADMIN',
        },
        {
          id: 'org-sub-002',
          name: 'Crescent Textile Mills (Karachi)',
          taxId: 'NTN-1823904-8',
          role: 'DISPATCHER',
        },
      ];
      setOrganizations(initialOrgs);
      const current = initialOrgs.find((o) => o.id === savedOrgId) || initialOrgs[0];
      setActiveOrg(current);
      setActiveOrgId(current.id);
    } catch (err) {
      console.warn('Failed to restore session:', err);
      clearAuthToken();
      setUser(null);
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initialize session on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      const savedToken = initAuthToken();
      if (savedToken) {
        fetchCurrentUser(savedToken);
      } else {
        setIsLoading(false);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchCurrentUser]);

  const login = async (emailOrPhone: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      const res = await apiClient.login(emailOrPhone, password);
      if (res && res.access_token) {
        saveAuthToken(res.access_token);
        setToken(res.access_token);
        setUser(res.user);
        if (typeof window !== 'undefined') {
          localStorage.setItem('loadify_auth_user', JSON.stringify(res.user));
        }
        const defaultOrg: UserOrganization = {
          id: 'org-pk-01',
          name: 'Loadify Enterprise Partner',
          role: 'ADMIN',
        };
        setOrganizations([defaultOrg]);
        setActiveOrg(defaultOrg);
        setActiveOrgId(defaultOrg.id);
        return true;
      }
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid credentials';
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
      if (res && res.access_token) {
        saveAuthToken(res.access_token);
        setToken(res.access_token);
        setUser(res.user);
        if (typeof window !== 'undefined') {
          localStorage.setItem('loadify_auth_user', JSON.stringify(res.user));
        }

        // Create initial organization
        try {
          const org = await apiClient.createOrganization(payload.companyName, payload.taxId);
          if (org) {
            const newOrg: UserOrganization = {
              id: org.id || 'org-new',
              name: org.name || payload.companyName,
              taxId: org.taxId || payload.taxId,
              role: 'ADMIN',
            };
            setOrganizations([newOrg]);
            setActiveOrg(newOrg);
            setActiveOrgId(newOrg.id);
          }
        } catch {
          const fallbackOrg: UserOrganization = {
            id: 'org-new',
            name: payload.companyName,
            taxId: payload.taxId,
            role: 'ADMIN',
          };
          setOrganizations([fallbackOrg]);
          setActiveOrg(fallbackOrg);
          setActiveOrgId(fallbackOrg.id);
        }
        return true;
      }
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      console.error('Signup failed:', msg);
      throw new Error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    clearAuthToken();
    setUser(null);
    setToken(null);
    setActiveOrg(null);
    setOrganizations([]);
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
      const newOrg: UserOrganization = {
        id: created.id || `org-${Date.now()}`,
        name: created.name || name,
        taxId: created.taxId || taxId,
        role: 'ADMIN',
      };
      setOrganizations((prev) => [...prev, newOrg]);
      setActiveOrg(newOrg);
      setActiveOrgId(newOrg.id);
      return newOrg;
    } catch {
      const localOrg: UserOrganization = {
        id: `org-${Date.now()}`,
        name,
        taxId,
        role: 'ADMIN',
      };
      setOrganizations((prev) => [...prev, localOrg]);
      setActiveOrg(localOrg);
      setActiveOrgId(localOrg.id);
      return localOrg;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        activeOrg,
        organizations,
        isLoading,
        login,
        signup,
        logout,
        switchOrg,
        createOrg,
      }}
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
