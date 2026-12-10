export type RouteGate = 'render' | 'loading' | 'redirect-login' | 'redirect-home';

const AUTH_ROUTES = ['/login', '/signup'];

export function isAuthRoute(pathname: string | null | undefined): boolean {
  return AUTH_ROUTES.includes(pathname ?? '');
}

/** Decides what the shell may show: protected pages need a server-confirmed session. */
export function routeGate({
  pathname,
  hasUser,
  isLoading,
}: {
  pathname: string | null | undefined;
  hasUser: boolean;
  isLoading: boolean;
}): RouteGate {
  if (isAuthRoute(pathname)) return hasUser && !isLoading ? 'redirect-home' : 'render';
  if (isLoading) return 'loading';
  return hasUser ? 'render' : 'redirect-login';
}
