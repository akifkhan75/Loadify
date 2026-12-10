import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { validateEnv } from './common/config/env.js';
import { configureApp } from './app.setup.js';
import { initObservability } from './common/observability/telemetry.js';

async function bootstrap() {
  validateEnv();
  await initObservability('loadify-api');

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true, // Required for webhook HMAC signature verification against raw bytes
  });
  app.useLogger(app.get(Logger));

  configureApp(app);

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
