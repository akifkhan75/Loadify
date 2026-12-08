import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminIpAllowlistGuard } from './admin-ip.guard.js';
import { MfaGuard } from './mfa.guard.js';
import { PermissionsGuard } from './permissions.guard.js';
import { RolesGuard } from './roles.guard.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

function ctx(req: any): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => 'handler',
    getClass: () => 'class',
  } as unknown as ExecutionContext;
}

function reflectorReturning(value: unknown): Reflector {
  return { getAllAndOverride: vi.fn().mockReturnValue(value) } as unknown as Reflector;
}

describe('AdminIpAllowlistGuard', () => {
  const guard = new AdminIpAllowlistGuard();
  const original = process.env.ADMIN_IP_ALLOWLIST;
  afterEach(() => {
    if (original === undefined) delete process.env.ADMIN_IP_ALLOWLIST;
    else process.env.ADMIN_IP_ALLOWLIST = original;
  });

  it('ignores non-admin users and anonymous requests', () => {
    process.env.ADMIN_IP_ALLOWLIST = '10.0.0.1';
    expect(guard.canActivate(ctx({ user: { role: 'USER' }, ip: '1.1.1.1' }))).toBe(true);
    expect(guard.canActivate(ctx({}))).toBe(true);
  });

  it('is disabled when the allowlist is unset or blank', () => {
    delete process.env.ADMIN_IP_ALLOWLIST;
    expect(guard.canActivate(ctx({ user: { role: 'ADMIN' }, ip: '1.1.1.1' }))).toBe(true);
    process.env.ADMIN_IP_ALLOWLIST = '   ';
    expect(guard.canActivate(ctx({ user: { role: 'ADMIN' }, ip: '1.1.1.1' }))).toBe(true);
  });

  it('allows an admin from an allowlisted IP', () => {
    process.env.ADMIN_IP_ALLOWLIST = '10.0.0.1, 10.0.0.2';
    expect(guard.canActivate(ctx({ user: { role: 'ADMIN' }, ip: '10.0.0.2' }))).toBe(true);
  });

  it('falls back to the socket address when req.ip is missing', () => {
    process.env.ADMIN_IP_ALLOWLIST = '10.0.0.1';
    const req = { user: { role: 'ADMIN' }, socket: { remoteAddress: '10.0.0.1' } };
    expect(guard.canActivate(ctx(req))).toBe(true);
  });

  it('rejects an admin from a non-allowlisted IP', () => {
    process.env.ADMIN_IP_ALLOWLIST = '10.0.0.1';
    expect(() => guard.canActivate(ctx({ user: { role: 'ADMIN' }, ip: '6.6.6.6' }))).toThrow(ForbiddenException);
  });

  it('rejects when no IP can be determined', () => {
    process.env.ADMIN_IP_ALLOWLIST = '10.0.0.1';
    expect(() => guard.canActivate(ctx({ user: { role: 'ADMIN' } }))).toThrow(ForbiddenException);
  });

  it('does not trust a spoofed x-forwarded-for header', () => {
    process.env.ADMIN_IP_ALLOWLIST = '10.0.0.1';
    const req = { user: { role: 'ADMIN' }, ip: '6.6.6.6', headers: { 'x-forwarded-for': '10.0.0.1' } };
    expect(() => guard.canActivate(ctx(req))).toThrow(ForbiddenException);
  });
});

describe('MfaGuard', () => {
  const findUnique = vi.fn();
  const guard = new MfaGuard({ account: { findUnique } } as any);
  const original = process.env.MFA_ENFORCE;
  beforeEach(() => {
    findUnique.mockReset();
    delete process.env.MFA_ENFORCE;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.MFA_ENFORCE;
    else process.env.MFA_ENFORCE = original;
  });

  it('skips non-admin and anonymous requests', async () => {
    expect(await guard.canActivate(ctx({ user: { id: 'u', role: 'USER' } }))).toBe(true);
    expect(await guard.canActivate(ctx({}))).toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('rejects when the admin account does not exist', async () => {
    findUnique.mockResolvedValue(null);
    await expect(guard.canActivate(ctx({ user: { id: 'a', role: 'ADMIN' } }))).rejects.toThrow('Account not found');
  });

  it('requires enrollment when MFA_ENFORCE=true', async () => {
    process.env.MFA_ENFORCE = 'true';
    findUnique.mockResolvedValue({ mfaEnabled: false });
    await expect(guard.canActivate(ctx({ user: { id: 'a', role: 'ADMIN' } }))).rejects.toThrow('enrollment required');
  });

  it('allows unenrolled admins when enforcement is off', async () => {
    findUnique.mockResolvedValue({ mfaEnabled: false });
    expect(await guard.canActivate(ctx({ user: { id: 'a', role: 'ADMIN' } }))).toBe(true);
  });

  it('rejects an enrolled admin whose token is not MFA-verified', async () => {
    findUnique.mockResolvedValue({ mfaEnabled: true });
    await expect(
      guard.canActivate(ctx({ user: { id: 'a', role: 'ADMIN', mfaVerified: false } })),
    ).rejects.toThrow('MFA verification required');
  });

  it('allows an enrolled admin with a verified token', async () => {
    findUnique.mockResolvedValue({ mfaEnabled: true });
    expect(await guard.canActivate(ctx({ user: { id: 'a', role: 'ADMIN', mfaVerified: true } }))).toBe(true);
  });
});

describe('PermissionsGuard', () => {
  it('allows when no permissions are required', () => {
    expect(new PermissionsGuard(reflectorReturning(undefined)).canActivate(ctx({}))).toBe(true);
    expect(new PermissionsGuard(reflectorReturning([])).canActivate(ctx({}))).toBe(true);
  });

  it('rejects when the user has no role', () => {
    const guard = new PermissionsGuard(reflectorReturning(['finance.refund']));
    expect(() => guard.canActivate(ctx({ user: {} }))).toThrow('User role is required');
  });

  it('allows an admin holding the permission', () => {
    const guard = new PermissionsGuard(reflectorReturning(['finance.refund']));
    expect(guard.canActivate(ctx({ user: { role: 'ADMIN' } }))).toBe(true);
  });

  it('rejects a role lacking the permission', () => {
    const guard = new PermissionsGuard(reflectorReturning(['finance.refund']));
    expect(() => guard.canActivate(ctx({ user: { role: 'DRIVER' } }))).toThrow('Insufficient permissions');
  });

  it('requires every listed permission', () => {
    const guard = new PermissionsGuard(reflectorReturning(['finance.refund', 'org.manage_members']));
    expect(() => guard.canActivate(ctx({ user: { role: 'ADMIN' } }))).toThrow(ForbiddenException);
  });
});

describe('RolesGuard', () => {
  it('allows when no roles are restricted', () => {
    expect(new RolesGuard(reflectorReturning(undefined)).canActivate(ctx({}))).toBe(true);
  });

  it('rejects anonymous and role-less users', () => {
    const guard = new RolesGuard(reflectorReturning(['ADMIN']));
    expect(() => guard.canActivate(ctx({}))).toThrow('User role is required');
    expect(() => guard.canActivate(ctx({ user: {} }))).toThrow('User role is required');
  });

  it('allows a matching role', () => {
    expect(new RolesGuard(reflectorReturning(['DRIVER', 'ADMIN'])).canActivate(ctx({ user: { role: 'DRIVER' } }))).toBe(true);
  });

  it('rejects a non-matching role', () => {
    expect(() => new RolesGuard(reflectorReturning(['ADMIN'])).canActivate(ctx({ user: { role: 'USER' } }))).toThrow(
      'Insufficient permissions',
    );
  });
});

describe('JwtAuthGuard.handleRequest', () => {
  const guard = new JwtAuthGuard();

  it('returns the user when authenticated', () => {
    const user = { id: 'u1' };
    expect(guard.handleRequest(null, user, null)).toBe(user);
  });

  it('throws Unauthorized when there is no user', () => {
    expect(() => guard.handleRequest(null, false, null)).toThrow(UnauthorizedException);
  });

  it('rethrows the underlying error', () => {
    const err = new Error('boom');
    expect(() => guard.handleRequest(err, null, null)).toThrow(err);
  });
});
