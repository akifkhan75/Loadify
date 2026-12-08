// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  cookieMode: false,
  savedToken: null as string | null,
  activeOrgId: null as string | null,
  api: {
    getMe: vi.fn(),
    listOrganizations: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    createOrganization: vi.fn(),
    logout: vi.fn(),
  },
  saveAuthToken: vi.fn(),
  clearAuthToken: vi.fn(),
  setActiveOrgId: vi.fn(),
}));

vi.mock('../../lib/api', () => ({
  apiClient: mocks.api,
  initAuthToken: () => mocks.savedToken,
  saveAuthToken: mocks.saveAuthToken,
  clearAuthToken: mocks.clearAuthToken,
  getActiveOrgId: () => mocks.activeOrgId,
  setActiveOrgId: mocks.setActiveOrgId,
}));
vi.mock('../../lib/auth-cookies', () => ({ cookieAuthEnabled: () => mocks.cookieMode }));

import { AuthProvider, useAuth } from '../AuthContext';

const USER = { id: 'u1', mobile: '+923001234567', role: 'USER' as const, firstName: 'Ali' };
const ORG_A = { id: 'a0000000-0000-4000-8000-000000000001', name: 'Acme', taxId: 'T1', role: 'OWNER' as const };
const ORG_B = { id: 'b0000000-0000-4000-8000-000000000002', name: 'Beta', role: 'DISPATCHER' as const };

let auth: ReturnType<typeof useAuth>;
function Probe() {
  auth = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(auth.isLoading)}</span>
      <span data-testid="user">{auth.user?.id ?? 'none'}</span>
      <span data-testid="token">{auth.token ?? 'none'}</span>
      <span data-testid="active">{auth.activeOrg?.id ?? 'none'}</span>
      <span data-testid="orgs">{auth.organizations.map((o) => o.name).join(',') || 'none'}</span>
    </div>
  );
}
const mount = () => render(<AuthProvider><Probe /></AuthProvider>);
const text = (id: string) => screen.getByTestId(id).textContent;
const settled = () => waitFor(() => expect(text('loading')).toBe('false'));

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookieMode = false;
    mocks.savedToken = null;
    mocks.activeOrgId = null;
    mocks.api.listOrganizations.mockResolvedValue([ORG_A, ORG_B]);
    mocks.api.logout.mockResolvedValue({});
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('session restore', () => {
    it('stays signed out, without calling the API, when there is no token and cookies are off', async () => {
      mount();
      await settled();
      expect(text('user')).toBe('none');
      expect(mocks.api.getMe).not.toHaveBeenCalled();
    });

    it('restores the real user and organizations from the server when a token exists', async () => {
      mocks.savedToken = 'tok';
      mocks.api.getMe.mockResolvedValue(USER);
      mount();
      await settled();
      expect(text('user')).toBe('u1');
      expect(text('token')).toBe('tok');
      expect(text('orgs')).toBe('Acme,Beta');
      expect(text('active')).toBe(ORG_A.id);
    });

    it('prefers the previously selected organization when it is still a member', async () => {
      mocks.savedToken = 'tok';
      mocks.activeOrgId = ORG_B.id;
      mocks.api.getMe.mockResolvedValue(USER);
      mount();
      await settled();
      expect(text('active')).toBe(ORG_B.id);
    });

    it('ignores a stale selected organization the user no longer belongs to', async () => {
      mocks.savedToken = 'tok';
      mocks.activeOrgId = 'removed-org';
      mocks.api.getMe.mockResolvedValue(USER);
      mount();
      await settled();
      expect(text('active')).toBe(ORG_A.id);
    });

    it('clears an invalid/expired token instead of showing a made-up identity', async () => {
      mocks.savedToken = 'expired';
      mocks.api.getMe.mockRejectedValue(new Error('401'));
      mount();
      await settled();
      expect(text('user')).toBe('none');
      expect(text('orgs')).toBe('none');
      expect(mocks.clearAuthToken).toHaveBeenCalled();
    });

    it('in cookie mode restores via the cookie even though no token is readable', async () => {
      mocks.cookieMode = true;
      mocks.api.getMe.mockResolvedValue(USER);
      mount();
      await settled();
      expect(mocks.api.getMe).toHaveBeenCalled();
      expect(text('user')).toBe('u1');
      expect(text('token')).toBe('none');
    });

    it('shows no organizations (and no fabricated ones) when the list cannot be loaded', async () => {
      mocks.savedToken = 'tok';
      mocks.api.getMe.mockResolvedValue(USER);
      mocks.api.listOrganizations.mockRejectedValue(new Error('500'));
      mount();
      await settled();
      expect(text('user')).toBe('u1');
      expect(text('orgs')).toBe('none');
      expect(text('active')).toBe('none');
    });

    it('handles a user with no organizations yet', async () => {
      mocks.savedToken = 'tok';
      mocks.api.getMe.mockResolvedValue(USER);
      mocks.api.listOrganizations.mockResolvedValue([]);
      mount();
      await settled();
      expect(text('active')).toBe('none');
      expect(mocks.setActiveOrgId).not.toHaveBeenCalled();
    });

    it('does not update state after unmount', async () => {
      mocks.savedToken = 'tok';
      let resolve!: (u: typeof USER) => void;
      mocks.api.getMe.mockReturnValue(new Promise((r) => (resolve = r)));
      const { unmount } = mount();
      unmount();
      resolve(USER);
      await Promise.resolve();
      expect(mocks.api.listOrganizations).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('saves the bearer token and loads real organizations', async () => {
      mount();
      await settled();
      mocks.api.login.mockResolvedValue({ access_token: 'AT', refresh_token: 'RT', user: USER });
      await act(async () => {
        expect(await auth.login('+923001234567', 'pw')).toBe(true);
      });
      expect(mocks.saveAuthToken).toHaveBeenCalledWith('AT');
      expect(text('user')).toBe('u1');
      expect(text('orgs')).toBe('Acme,Beta');
      expect(mocks.setActiveOrgId).toHaveBeenCalledWith(ORG_A.id);
    });

    it('succeeds in cookie mode where the response body has a user but no tokens', async () => {
      mocks.cookieMode = true;
      mocks.api.getMe.mockRejectedValue(new Error('401'));
      mount();
      await settled();
      mocks.api.login.mockResolvedValue({ user: USER });
      await act(async () => {
        expect(await auth.login('+923001234567', 'pw')).toBe(true);
      });
      expect(mocks.saveAuthToken).not.toHaveBeenCalled();
      expect(text('user')).toBe('u1');
    });

    it('throws (so the page shows an error) when the response has no user, and creates no session', async () => {
      mount();
      await settled();
      mocks.api.login.mockResolvedValue({});
      await act(async () => {
        await expect(auth.login('x', 'y')).rejects.toThrow('Invalid credentials');
      });
      expect(text('user')).toBe('none');
    });

    it('surfaces the server error message', async () => {
      mount();
      await settled();
      mocks.api.login.mockRejectedValue(new Error('Account temporarily locked'));
      await act(async () => {
        await expect(auth.login('x', 'y')).rejects.toThrow('Account temporarily locked');
      });
      expect(text('loading')).toBe('false');
    });

    it("shows the API's own message instead of axios' generic text", async () => {
      mount();
      await settled();
      const axiosLike = Object.assign(new Error('Request failed with status code 401'), { response: { data: { message: 'Invalid credentials' } } });
      mocks.api.login.mockRejectedValue(axiosLike);
      await act(async () => {
        await expect(auth.login('x', 'y')).rejects.toThrow('Invalid credentials');
      });
      mocks.api.register.mockRejectedValue(Object.assign(new Error('Request failed with status code 409'), { response: { data: { message: 'Mobile number already in use' } } }));
      await act(async () => {
        await expect(auth.signup({ phone: 'p', email: 'e', password: 'secret1', companyName: 'c' })).rejects.toThrow('Mobile number already in use');
      });
    });

    it('uses a generic message for non-Error rejections', async () => {
      mount();
      await settled();
      mocks.api.login.mockRejectedValue('nope');
      await act(async () => {
        await expect(auth.login('x', 'y')).rejects.toThrow('Invalid credentials');
      });
    });
  });

  describe('signup', () => {
    const payload = { phone: '+923001234567', email: 'a@b.c', password: 'secret1', companyName: 'Acme', taxId: 'T1' };

    it('registers as a plain USER, creates the organization on the server and selects it', async () => {
      mount();
      await settled();
      mocks.api.register.mockResolvedValue({ access_token: 'AT', refresh_token: 'RT', user: USER });
      mocks.api.createOrganization.mockResolvedValue({ id: ORG_B.id });
      await act(async () => {
        expect(await auth.signup(payload)).toBe(true);
      });
      expect(mocks.api.register).toHaveBeenCalledWith({ mobile: payload.phone, password: payload.password, role: 'USER', firstName: 'Acme' });
      expect(mocks.api.createOrganization).toHaveBeenCalledWith('Acme', 'T1');
      expect(text('active')).toBe(ORG_B.id);
    });

    it('still signs the user in when organization setup fails, without inventing an organization', async () => {
      mount();
      await settled();
      mocks.api.register.mockResolvedValue({ access_token: 'AT', user: USER });
      mocks.api.createOrganization.mockRejectedValue(new Error('500'));
      mocks.api.listOrganizations.mockResolvedValue([]);
      await act(async () => {
        expect(await auth.signup(payload)).toBe(true);
      });
      expect(text('user')).toBe('u1');
      expect(text('orgs')).toBe('none');
    });

    it('throws when registration returns no user or the API rejects', async () => {
      mount();
      await settled();
      mocks.api.register.mockResolvedValue({});
      await act(async () => {
        await expect(auth.signup(payload)).rejects.toThrow('Registration failed');
      });
      mocks.api.register.mockRejectedValue(new Error('Mobile number already in use'));
      await act(async () => {
        await expect(auth.signup(payload)).rejects.toThrow('Mobile number already in use');
      });
      mocks.api.register.mockRejectedValue(42);
      await act(async () => {
        await expect(auth.signup(payload)).rejects.toThrow('Registration failed');
      });
      expect(text('user')).toBe('none');
    });
  });

  describe('logout / switchOrg / createOrg', () => {
    async function signedIn() {
      mocks.savedToken = 'tok';
      mocks.api.getMe.mockResolvedValue(USER);
      mount();
      await settled();
    }

    it('revokes the server session and clears all local state', async () => {
      await signedIn();
      act(() => auth.logout());
      expect(mocks.api.logout).toHaveBeenCalled();
      expect(mocks.clearAuthToken).toHaveBeenCalled();
      expect(text('user')).toBe('none');
      expect(text('orgs')).toBe('none');
      expect(text('active')).toBe('none');
    });

    it('signs out locally even if the server call fails', async () => {
      await signedIn();
      mocks.api.logout.mockRejectedValue(new Error('network'));
      act(() => auth.logout());
      expect(text('user')).toBe('none');
    });

    it('switches only between organizations the user belongs to', async () => {
      await signedIn();
      act(() => auth.switchOrg(ORG_B.id));
      expect(text('active')).toBe(ORG_B.id);
      expect(mocks.setActiveOrgId).toHaveBeenLastCalledWith(ORG_B.id);
      act(() => auth.switchOrg('not-a-member-org'));
      expect(text('active')).toBe(ORG_B.id);
    });

    it('creates an organization on the server and returns the server record', async () => {
      await signedIn();
      const created = { id: 'c0000000-0000-4000-8000-000000000003', name: 'Gamma', role: 'OWNER' as const };
      mocks.api.createOrganization.mockResolvedValue({ id: created.id });
      mocks.api.listOrganizations.mockResolvedValue([ORG_A, ORG_B, created]);
      let result: unknown;
      await act(async () => {
        result = await auth.createOrg('Gamma', 'T3');
      });
      expect(result).toEqual(created);
      expect(text('active')).toBe(created.id);
    });

    it('returns null (and fabricates nothing) when creation fails', async () => {
      await signedIn();
      mocks.api.createOrganization.mockRejectedValue(new Error('403'));
      let result: unknown = 'unset';
      await act(async () => {
        result = await auth.createOrg('Gamma');
      });
      expect(result).toBeNull();
      expect(text('orgs')).toBe('Acme,Beta');
    });
  });

  it('useAuth requires a provider', () => {
    function Bare() {
      useAuth();
      return null;
    }
    expect(() => render(<Bare />)).toThrow('useAuth must be used within an AuthProvider');
  });
});
