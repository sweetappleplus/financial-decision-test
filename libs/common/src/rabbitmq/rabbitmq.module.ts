import { DynamicModule, Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RabbitMQConnectionService } from './rabbitmq-connection.service';
import { RABBITMQ_CONFIG } from './rabbitmq.constants';
import { RabbitMQConfig } from '../config/rabbitmq.config';

/**
 * Provides the shared, auto-reconnecting RabbitMQ connection plus the resolved
 * topology config. Import once per service with {@link RabbitMQModule.forRoot}.
 */
@Global()
@Module({})
export class RabbitMQModule {
  static forRoot(): DynamicModule {
    return {
      module: RabbitMQModule,
      imports: [ConfigModule],
      providers: [
        {
          provide: RABBITMQ_CONFIG,
          inject: [ConfigService],
          useFactory: (configService: ConfigService): RabbitMQConfig =>
            configService.getOrThrow<RabbitMQConfig>('rabbitmq'),
        },
        RabbitMQConnectionService,
      ],
      exports: [RabbitMQConnectionService, RABBITMQ_CONFIG],
    };
  }
}
