// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  pathname: '/',
  replace: vi.fn(),
  auth: { user: null as any, activeOrg: null as any, organizations: [] as any[], switchOrg: vi.fn(), logout: vi.fn(), isLoading: false },
}));

vi.mock('next/navigation', () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ replace: mocks.replace }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => mocks.auth }));

import AppShell from '../AppShell';

const USER = { id: 'u1', mobile: '+92', role: 'USER' };
const ORG = { id: 'o1', name: 'Acme Freight', taxId: 'T1', role: 'OWNER' };
const page = () => render(<AppShell><div data-testid="page">secret dashboard</div></AppShell>);

describe('AppShell route protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pathname = '/';
    Object.assign(mocks.auth, { user: null, activeOrg: null, organizations: [], isLoading: false });
  });
  afterEach(cleanup);

  it('redirects visitors without a session to /login and never renders the page', () => {
    page();
    expect(mocks.replace).toHaveBeenCalledWith('/login');
    expect(screen.queryByTestId('page')).toBeNull();
  });

  it('renders neither the page nor a redirect while the session is still loading', () => {
    mocks.auth.isLoading = true;
    page();
    expect(screen.queryByTestId('page')).toBeNull();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('renders the page with the real organization for signed-in users', () => {
    Object.assign(mocks.auth, { user: USER, activeOrg: ORG, organizations: [ORG] });
    page();
    expect(screen.getByTestId('page')).toBeTruthy();
    expect(screen.getByText(/Acme Freight/)).toBeTruthy();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('shows the auth pages to visitors without the app chrome', () => {
    mocks.pathname = '/login';
    page();
    expect(screen.getByTestId('page')).toBeTruthy();
    expect(screen.queryByText('Dashboard')).toBeNull();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('sends signed-in users away from the login page', () => {
    mocks.pathname = '/login';
    Object.assign(mocks.auth, { user: USER, activeOrg: ORG, organizations: [ORG] });
    page();
    expect(mocks.replace).toHaveBeenCalledWith('/');
  });
});
