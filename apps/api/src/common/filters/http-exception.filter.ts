import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import type { RequestWithId } from '../middleware/request-id.middleware.js';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithId>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse: any =
      exception instanceof HttpException
        ? exception.getResponse()
        : { message: 'Internal server error' };

    const message =
      typeof exceptionResponse === 'string'
        ? exceptionResponse
        : exceptionResponse.message || 'Something went wrong';

    const errors =
      exceptionResponse.message && Array.isArray(exceptionResponse.message)
        ? exceptionResponse.message
        : [];

    // originalUrl keeps the global prefix; the query string is dropped (it may carry signatures/tokens).
    const path = (request.originalUrl || request.url || '').split('?')[0];
    const requestId = request.requestId || (request.headers['x-request-id'] as string | undefined);

    if (status >= 500) {
      const err = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(`[${requestId ?? '-'}] ${request.method} ${path} -> ${status}: ${err.message}`, err.stack);
    }

    response.status(status).json({
      success: false,
      message: Array.isArray(message) ? message[0] : message,
      code: exception instanceof HttpException ? exception.name : 'INTERNAL_SERVER_ERROR',
      errors,
      timestamp: new Date().toISOString(),
      path,
      requestId: requestId ?? null,
    });
  }
}
