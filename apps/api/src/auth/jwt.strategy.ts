import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { ACCESS_COOKIE, assertCsrf, cookieAuthEnabled, isUnsafeMethod, readCookie } from '../common/auth/cookies.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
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

    return {
      id: payload.sub,
      mobile: payload.mobile,
      role: payload.role,
      mfaVerified: payload.mfaVerified !== false,
    };
  }
}
