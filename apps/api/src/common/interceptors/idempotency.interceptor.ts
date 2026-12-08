import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  ConflictException,
} from '@nestjs/common';
import { Observable, of, from } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';

const IDEMPOTENT_METHODS = new Set(['POST', 'PUT', 'PATCH']);

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const http = context.switchToHttp();
    const req = http.getRequest();
    const method = (req.method as string)?.toUpperCase();
    const key = req.headers['idempotency-key'] as string | undefined;

    if (!key || !IDEMPOTENT_METHODS.has(method)) {
      return next.handle();
    }

    // Replays are scoped to the authenticated account. Unauthenticated requests are never
    // replayed, otherwise one caller's cached response (e.g. auth tokens) could be served to another.
    if (!req.user?.id) {
      return next.handle();
    }

    const path = req.route?.path ? `${req.baseUrl || ''}${req.route.path}` : req.path || req.url;
    const accountId: string = req.user.id;
    const requestHash = createHash('sha256')
      .update(JSON.stringify(req.body ?? {}))
      .digest('hex');

    return from(
      this.prisma.idempotencyRecord.findFirst({
        where: {
          key,
          method,
          path,
          accountId,
        },
      }),
    ).pipe(
      switchMap((existing) => {
        if (existing) {
          if (existing.requestHash && existing.requestHash !== requestHash) {
            throw new ConflictException('Idempotency-Key reused with different payload');
          }
          return of(existing.responseBody);
        }

        return next.handle().pipe(
          tap(async (body) => {
            const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
            try {
              await this.prisma.idempotencyRecord.create({
                data: {
                  key,
                  method,
                  path,
                  accountId,
                  requestHash,
                  responseStatus: 200,
                  responseBody: body as any,
                  expiresAt,
                },
              });
            } catch {
              // Unique race: another request stored first — ignore
            }
          }),
        );
      }),
    );
  }
}
