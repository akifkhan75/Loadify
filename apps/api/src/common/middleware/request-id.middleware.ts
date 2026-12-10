import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

// Client-supplied ids are echoed in headers and logs, so only accept a safe, bounded charset.
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,128}$/;

export type RequestWithId = Request & { requestId?: string };

/** Returns the client-supplied id when it is safe to echo into headers/logs, otherwise a fresh UUID. */
export function resolveRequestId(incoming: unknown): string {
  const candidate = typeof incoming === 'string' ? incoming.trim() : undefined;
  return candidate && SAFE_REQUEST_ID.test(candidate) ? candidate : randomUUID();
}

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const requestId = resolveRequestId(req.header(REQUEST_ID_HEADER));
    (req as RequestWithId).requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);
    next();
  }
}
