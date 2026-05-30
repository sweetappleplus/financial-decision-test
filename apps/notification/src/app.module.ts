import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RabbitMQModule, rabbitmqConfig } from '@app/common';
import { telegramConfig } from './config/telegram.config';
import { TelegramModule } from './telegram/telegram.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [rabbitmqConfig, telegramConfig] }),
    RabbitMQModule.forRoot(),
    TelegramModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
