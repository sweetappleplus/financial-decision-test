import { randomUUID } from 'crypto';
import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfirmChannel } from 'amqplib';
import { ChannelWrapper } from 'amqp-connection-manager';
import {
  EventMessage,
  RabbitMQConfig,
  RabbitMQConnectionService,
  RABBITMQ_CONFIG,
  retry,
} from '@app/common';
import { PublishEventDto } from './dto/publish-event.dto';

export interface PublishResult {
  id: string;
  type: string;
  occurredAt: string;
  correlationId: string;
  published: boolean;
}

/**
 * Publishes domain events to RabbitMQ.
 *
 * Reliability guarantees:
 *  - **Idempotency**: every event gets a server-minted UUID, also stamped as the
 *    AMQP `messageId`, so downstream consumers can deduplicate.
 *  - **Publisher confirms**: the underlying channel is a ConfirmChannel; the
 *    publish promise only resolves once the broker acks the message.
 *  - **Retries**: transient publish/connection failures are retried with
 *    exponential backoff; while fully disconnected, amqp-connection-manager also
 *    queues the publish and flushes it on reconnect.
 *  - **Durability**: messages are persistent and the exchange is durable.
 */
@Injectable()
export class EventPublisherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventPublisherService.name);
  private channel!: ChannelWrapper;

  constructor(
    private readonly connection: RabbitMQConnectionService,
    @Inject(RABBITMQ_CONFIG) private readonly config: RabbitMQConfig,
  ) {}

  onModuleInit(): void {
    this.channel = this.connection.createChannel({
      name: 'producer:events',
      json: true,
      // Re-asserted automatically on every (re)connect.
      setup: (channel: ConfirmChannel) =>
        channel.assertExchange(this.config.events.exchange, 'topic', { durable: true }),
    });
  }

  async publish(dto: PublishEventDto): Promise<PublishResult> {
    const event: EventMessage = {
      id: randomUUID(),
      type: dto.type,
      payload: dto.payload,
      occurredAt: new Date().toISOString(),
      correlationId: dto.correlationId ?? randomUUID(),
      metadata: {
        source: 'producer-service',
        ...(dto.chatId ? { chatId: dto.chatId } : {}),
      },
    };

    await retry(
      () =>
        this.channel.publish(this.config.events.exchange, this.config.events.routingKey, event, {
          persistent: true,
          contentType: 'application/json',
          messageId: event.id,
          correlationId: event.correlationId,
          timestamp: Date.now(),
          type: event.type,
        }),
      {
        retries: this.config.producer.publishRetries,
        delayMs: this.config.producer.publishRetryDelayMs,
        onRetry: (attempt, error) =>
          this.logger.warn(
            `Publish attempt ${attempt} for event ${event.id} failed: ${
              (error as Error)?.message ?? error
            }. Retrying...`,
          ),
      },
    );

    this.logger.log(`Published event ${event.id} (type=${event.type}) — broker confirmed`);

    return {
      id: event.id,
      type: event.type,
      occurredAt: event.occurredAt,
      correlationId: event.correlationId!,
      published: true,
    };
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
  }
}
