import { describe, it, expect } from 'vitest';
import { buildCsp } from '../csp';

const directive = (csp: string, name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `));

describe('buildCsp', () => {
  it('limits connections to this app and the configured API origin only', () => {
    const csp = buildCsp({ apiUrl: 'https://api.loadify.pk/api', dev: false });
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://api.loadify.pk");
  });

  it('does not allow connections to arbitrary https hosts or a hardcoded localhost', () => {
    const connect = directive(buildCsp({ apiUrl: 'https://api.loadify.pk/api', dev: false }), 'connect-src')!;
    expect(connect).not.toMatch(/\shttps:(\s|$)/);
    expect(connect).not.toContain('localhost');
  });

  it('follows a non-default local API port', () => {
    expect(directive(buildCsp({ apiUrl: 'http://localhost:3100/api', dev: true }), 'connect-src')).toContain('http://localhost:3100');
  });

  it('defaults to the standard local API when none is configured', () => {
    expect(directive(buildCsp({ dev: true }), 'connect-src')).toBe("connect-src 'self' http://localhost:3000");
    expect(directive(buildCsp({ apiUrl: '', dev: true }), 'connect-src')).toContain('http://localhost:3000');
  });

  it('allows unsafe-eval only in development', () => {
    expect(directive(buildCsp({ dev: true }), 'script-src')).toContain("'unsafe-eval'");
    expect(directive(buildCsp({ dev: false }), 'script-src')).not.toContain("'unsafe-eval'");
  });

  it('keeps the framing and form protections', () => {
    const csp = buildCsp({ dev: false });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("base-uri 'self'");
  });

  it('fails fast on a malformed API URL instead of silently weakening the policy', () => {
    expect(() => buildCsp({ apiUrl: 'not a url', dev: false })).toThrow();
  });
});
