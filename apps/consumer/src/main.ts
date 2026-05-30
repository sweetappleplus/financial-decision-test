import { Logger, LogLevel } from '@nestjs/common';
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
  // The consumer is a background worker; it also exposes a tiny HTTP surface for
  // health checks and Swagger so it plays nicely with orchestrators.
  const app = await NestFactory.create(AppModule, { logger: logLevels() });
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Consumer Service')
    .setDescription('Consumes events from RabbitMQ with manual ack, retries and a DLQ')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(process.env.CONSUMER_HTTP_PORT ?? 3001);
  await app.listen(port);
  Logger.log(
    `Consumer service listening on http://localhost:${port} (Swagger: /docs)`,
    'Bootstrap',
  );
}

void bootstrap();
