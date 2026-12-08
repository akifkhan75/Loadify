import { describe, it, expect } from 'vitest';
import { routeGate, isAuthRoute } from '../route-gate';

describe('routeGate', () => {
  it('never shows protected pages without a confirmed session', () => {
    expect(routeGate({ pathname: '/', hasUser: false, isLoading: false })).toBe('redirect-login');
    expect(routeGate({ pathname: '/billing', hasUser: false, isLoading: false })).toBe('redirect-login');
  });

  it('shows a neutral loading state (not protected content) while the session is being restored', () => {
    expect(routeGate({ pathname: '/', hasUser: false, isLoading: true })).toBe('loading');
    expect(routeGate({ pathname: '/shipments', hasUser: true, isLoading: true })).toBe('loading');
  });

  it('renders protected pages for signed-in users', () => {
    expect(routeGate({ pathname: '/shipments', hasUser: true, isLoading: false })).toBe('render');
  });

  it('renders the auth pages for visitors, including while loading', () => {
    expect(routeGate({ pathname: '/login', hasUser: false, isLoading: false })).toBe('render');
    expect(routeGate({ pathname: '/signup', hasUser: false, isLoading: true })).toBe('render');
  });

  it('sends signed-in users away from the auth pages, but not mid-login while loading', () => {
    expect(routeGate({ pathname: '/login', hasUser: true, isLoading: false })).toBe('redirect-home');
    expect(routeGate({ pathname: '/signup', hasUser: true, isLoading: true })).toBe('render');
  });

  it('treats a missing pathname as a protected route', () => {
    expect(routeGate({ pathname: null, hasUser: false, isLoading: false })).toBe('redirect-login');
    expect(isAuthRoute(undefined)).toBe(false);
    expect(isAuthRoute('/login')).toBe(true);
  });
});
