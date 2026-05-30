import { ValidationPipe, Logger, LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

const logLevels = (): LogLevel[] => {
  const order: LogLevel[] = ['error', 'warn', 'log', 'debug', 'verbose'];
  const level = (process.env.LOG_LEVEL as LogLevel) ?? 'log';
  const idx = order.indexOf(level);
  return idx === -1 ? ['error', 'warn', 'log'] : order.slice(0, idx + 1);
};

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: logLevels() });

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Producer Service')
    .setDescription('Publishes domain events to RabbitMQ with confirms, retries and idempotency')
    .setVersion('1.0')
    .addTag('events')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(process.env.PRODUCER_HTTP_PORT ?? 3000);
  await app.listen(port);
  Logger.log(
    `Producer service listening on http://localhost:${port} (Swagger: /docs)`,
    'Bootstrap',
  );
}

void bootstrap();
