import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

/**
 * HTTP hardening shared by main.ts and the integration tests, so tests exercise
 * exactly the production configuration (OWASP A05 Security Misconfiguration).
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const express = app as NestExpressApplication;

  express.set('trust proxy', 1); // behind the nginx reverse proxy: real client IP for rate limiting
  express.disable('x-powered-by');
  express.useBodyParser('json', { limit: '100kb' });

  app.use(helmet());
  app.enableCors({ origin: config.getOrThrow<string>('CORS_ORIGIN'), credentials: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip unknown properties (mass assignment)
      forbidNonWhitelisted: true, // ... and reject requests that send them
      transform: true,
    }),
  );
  app.enableShutdownHooks();

  const openApi = new DocumentBuilder()
    .setTitle('MediClinic API')
    .setDescription('Clinic management: appointments, patient records, prescriptions')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, openApi), {
    jsonDocumentUrl: 'api/docs-json',
  });
}
