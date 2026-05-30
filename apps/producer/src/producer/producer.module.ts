import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventPublisherService } from './event-publisher.service';

@Module({
  controllers: [EventsController],
  providers: [EventPublisherService],
  exports: [EventPublisherService],
})
export class ProducerModule {}
