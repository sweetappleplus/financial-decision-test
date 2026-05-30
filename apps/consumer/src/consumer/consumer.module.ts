import { Module } from '@nestjs/common';
import { IdempotencyModule } from '@app/common';
import { EventConsumerService } from './event-consumer.service';
import { EventProcessorService } from './event-processor.service';
import { NotificationPublisherService } from './notification-publisher.service';

@Module({
  imports: [IdempotencyModule],
  providers: [EventConsumerService, EventProcessorService, NotificationPublisherService],
})
export class ConsumerModule {}
