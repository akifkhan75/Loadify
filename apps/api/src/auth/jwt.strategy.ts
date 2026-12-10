import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ACCESS_COOKIE, assertCsrf, cookieAuthEnabled, isUnsafeMethod, readCookie } from '../common/auth/cookies.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is required');
    }
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req: any) => (cookieAuthEnabled() ? readCookie(req, ACCESS_COOKIE) : null),
      ]),
      ignoreExpiration: false,
      secretOrKey: secret,
      algorithms: ['HS256'],
      passReqToCallback: true,
    });
  }

  async validate(req: any, payload: any) {
    // Cookie-borne credentials are ambient, so unsafe requests need a CSRF token.
    const viaBearer = ExtractJwt.fromAuthHeaderAsBearerToken()(req) !== null;
    if (!viaBearer && isUnsafeMethod(req?.method)) assertCsrf(req);

    // The token is only as good as the session it was issued for: logout, revocation and refresh-token reuse
    // detection all revoke the session, and must stop access immediately rather than when the JWT expires.
    if (typeof payload.sid !== 'string' || !payload.sid) throw new UnauthorizedException('Session is no longer valid');
    const session = await this.prisma.session.findFirst({
      where: { id: payload.sid, accountId: payload.sub, isRevoked: false, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (!session) throw new UnauthorizedException('Session is no longer valid');

    return {
      id: payload.sub,
      mobile: payload.mobile,
      role: payload.role,
      mfaVerified: payload.mfaVerified !== false,
    };
  }
}
