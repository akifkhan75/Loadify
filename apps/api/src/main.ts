import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { validateEnv } from './common/config/env.js';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware.js';
import { initObservability } from './common/observability/telemetry.js';

async function bootstrap() {
  validateEnv();
  await initObservability('loadify-api');

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true, // Required for webhook HMAC signature verification against raw bytes
  });
  app.useLogger(app.get(Logger));

  // Trust the first proxy hop so req.ip gives the real client IP.
  // Set to the number of trusted proxies (1 for a single ALB/nginx/Cloudflare).
  // PROXY_TRUST_HOPS=0 disables (direct access mode, the default).
  const proxyHops = parseInt(process.env.PROXY_TRUST_HOPS || '0', 10);
  if (proxyHops > 0) {
    const httpAdapter = app.getHttpAdapter();
    httpAdapter.getInstance().set('trust proxy', proxyHops);
  }

  const requestIdMiddleware = new RequestIdMiddleware();
  app.use((req: any, res: any, next: any) => requestIdMiddleware.use(req, res, next));

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );

  const allowedOrigins = process.env.CORS_ALLOWED_ORIGINS
    ? process.env.CORS_ALLOWED_ORIGINS.split(',').map((o) => o.trim())
    : [
        'http://localhost:3000',
        'http://localhost:3001',
        'http://127.0.0.1:3000',
        'http://127.0.0.1:3001',
      ];

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // A wildcard must never combine with credentialed (cookie) requests.
      const wildcardOk = allowedOrigins.includes('*') && process.env.COOKIE_AUTH_ENABLED !== 'true';
      if (!origin || allowedOrigins.includes(origin) || wildcardOk) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      }
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'stripe-signature',
      'x-signature',
      'x-request-id',
      'idempotency-key',
      'x-csrf-token',
    ],
    credentials: true,
  });
  app.setGlobalPrefix('api');

  const config = new DocumentBuilder()
    .setTitle('Loadify API')
    .setDescription(
      'The Loadify Platform API. Canonical versioning uses path prefix `/api/v1/*` (URI versioning).',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', name: 'Idempotency-Key', in: 'header' }, 'Idempotency-Key')
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, documentFactory);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
