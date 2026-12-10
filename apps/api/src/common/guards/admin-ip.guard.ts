import { CanActivate, ExecutionContext, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { Role } from '@prisma/client';

/**
 * Admin IP allowlist guard.
 *
 * IMPORTANT: Uses `req.ip` which respects Express `trust proxy` settings.
 * To use this safely behind a reverse proxy (e.g. nginx, ALB, Cloudflare),
 * configure `app.set('trust proxy', 1)` in main.ts so Express strips only
 * the first hop from x-forwarded-for. Without that, req.ip already returns
 * the direct connection IP, which is correct for direct access.
 *
 * We deliberately do NOT parse x-forwarded-for ourselves — that's spoofable
 * when the proxy hop count is unknown.
 */
@Injectable()
export class AdminIpAllowlistGuard implements CanActivate {
  private readonly logger = new Logger(AdminIpAllowlistGuard.name);

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user || user.role !== Role.ADMIN) return true;

    const raw = process.env.ADMIN_IP_ALLOWLIST?.trim();
    if (!raw) return true; // optional feature — disabled when unset

    const allow = raw.split(',').map((s) => s.trim()).filter(Boolean);

    // Use req.ip which respects Express trust proxy config,
    // falling back to socket remote address for non-Express contexts.
    const ip = req.ip || req.socket?.remoteAddress;

    if (!ip || !allow.includes(ip)) {
      this.logger.warn(`Admin IP denied: ${ip} not in allowlist`);
      throw new ForbiddenException('Admin access denied from this IP');
    }
    return true;
  }
}
