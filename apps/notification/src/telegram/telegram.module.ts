import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { IdempotencyModule } from '@app/common';
import { TelegramService } from './telegram.service';
import { TelegramController } from './telegram.controller';
import { NotificationConsumerService } from './notification-consumer.service';

@Module({
  imports: [HttpModule.register({ timeout: 10_000, maxRedirects: 2 }), IdempotencyModule],
  controllers: [TelegramController],
  providers: [TelegramService, NotificationConsumerService],
})
export class TelegramModule {}
