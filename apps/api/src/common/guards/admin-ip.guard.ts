import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';

@Injectable()
export class AdminIpAllowlistGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user || user.role !== Role.ADMIN) return true;

    const raw = process.env.ADMIN_IP_ALLOWLIST?.trim();
    if (!raw) return true; // optional feature — disabled when unset

    const allow = raw.split(',').map((s) => s.trim()).filter(Boolean);
    const ip =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress;

    if (!ip || !allow.includes(ip)) {
      throw new ForbiddenException('Admin access denied from this IP');
    }
    return true;
  }
}
