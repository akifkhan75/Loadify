import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';

/**
 * For ADMIN actors on sensitive routes:
 * - If account has mfaEnabled, require mfaVerified claim on JWT
 * - If MFA_ENFORCE=true, require enrollment before privileged actions
 */
@Injectable()
export class MfaGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user?.id || user.role !== Role.ADMIN) return true;

    const account = await this.prisma.account.findUnique({ where: { id: user.id } });
    if (!account) throw new ForbiddenException('Account not found');

    const enforce = process.env.MFA_ENFORCE === 'true';
    if (enforce && !account.mfaEnabled) {
      throw new ForbiddenException('Admin MFA enrollment required');
    }

    if (account.mfaEnabled && user.mfaVerified === false) {
      throw new ForbiddenException('MFA verification required');
    }

    return true;
  }
}
