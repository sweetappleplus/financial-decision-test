import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { ChannelWrapper } from 'amqp-connection-manager';
import {
  EventMessage,
  IdempotencyStore,
  RabbitMQConfig,
  RabbitMQConnectionService,
  RABBITMQ_CONFIG,
  RETRY_COUNT_HEADER,
} from '@app/common';
import { EventProcessorService } from './event-processor.service';
import { NotificationPublisherService } from './notification-publisher.service';

/**
 * Consumes events from RabbitMQ with **manual acknowledgement** and a
 * dead-letter-based retry strategy:
 *
 *   events.exchange ──(event.created)──▶ events.queue ─[consume]
 *                                              │ on error (retry < N)
 *                                              ▼
 *   events.exchange.retry ──▶ events.queue.retry  (TTL = retryDelayMs)
 *                                              │ TTL expires → dead-letter
 *                                              ▼ back to events.exchange (re-delivered)
 *
 *   after N failed attempts ──▶ events.exchange.dlx ──▶ events.queue.dlq (parked)
 *
 * Guarantees:
 *  - At-most-once *effect* via {@link IdempotencyStore} (dedupe by event id).
 *  - No message loss: the original delivery is only `ack`-ed after it has been
 *    safely processed, re-queued for retry, or parked in the DLQ.
 *  - Both successful and failed handling are logged.
 */
@Injectable()
export class EventConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventConsumerService.name);
  private channel!: ChannelWrapper;

  constructor(
    private readonly connection: RabbitMQConnectionService,
    private readonly processor: EventProcessorService,
    private readonly notifications: NotificationPublisherService,
    private readonly idempotency: IdempotencyStore,
    @Inject(RABBITMQ_CONFIG) private readonly config: RabbitMQConfig,
  ) {}

  onModuleInit(): void {
    const { events, consumer } = this.config;

    this.channel = this.connection.createChannel({
      name: 'consumer:events',
      json: false, // we manage (de)serialisation explicitly to control acks
      setup: async (channel: ConfirmChannel) => {
        // Primary exchange + work queue.
        await channel.assertExchange(events.exchange, 'topic', { durable: true });
        await channel.assertQueue(events.queue, { durable: true });
        await channel.bindQueue(events.queue, events.exchange, events.routingKey);

        // Retry queue: parks the message for `retryDelayMs` then dead-letters
        // it back to the primary exchange for redelivery.
        await channel.assertExchange(events.retryExchange, 'topic', { durable: true });
        await channel.assertQueue(events.retryQueue, {
          durable: true,
          arguments: {
            'x-dead-letter-exchange': events.exchange,
            'x-message-ttl': consumer.retryDelayMs,
          },
        });
        await channel.bindQueue(events.retryQueue, events.retryExchange, events.routingKey);

        // Dead-letter (parking) queue for poison messages.
        await channel.assertExchange(events.deadLetterExchange, 'topic', { durable: true });
        await channel.assertQueue(events.deadLetterQueue, { durable: true });
        await channel.bindQueue(events.deadLetterQueue, events.deadLetterExchange, '#');

        await channel.prefetch(consumer.prefetch);
        await channel.consume(events.queue, (msg) => this.handleMessage(msg), { noAck: false });

        this.logger.log(
          `Consuming from "${events.queue}" (prefetch=${consumer.prefetch}, maxRetries=${consumer.maxRetries})`,
        );
      },
    });
  }

  private async handleMessage(msg: ConsumeMessage | null): Promise<void> {
    if (!msg) {
      return; // consumer cancelled by the broker
    }

    const event = this.parse(msg);
    if (!event) {
      // Unparseable / poison payload — park immediately, never retry.
      this.logger.error('Discarding unparseable message → DLQ');
      this.sendToDeadLetter(msg);
      this.channel.ack(msg);
      return;
    }

    try {
      if (await this.idempotency.isProcessed(event.id)) {
        this.logger.warn(`Duplicate event ${event.id} ignored (already processed)`);
        this.channel.ack(msg);
        return;
      }

      const notification = await this.processor.process(event);
      await this.idempotency.markProcessed(event.id);
      await this.notifications.publish(notification);

      this.channel.ack(msg);
      this.logger.log(`Successfully processed event ${event.id} (type=${event.type})`);
    } catch (error) {
      this.handleFailure(msg, event, error);
    }
  }

  private handleFailure(msg: ConsumeMessage, event: EventMessage, error: unknown): void {
    const attempts = this.getRetryCount(msg);
    const reason = (error as Error)?.message ?? String(error);

    if (attempts < this.config.consumer.maxRetries) {
      const next = attempts + 1;
      this.logger.warn(
        `Processing event ${event.id} failed (attempt ${next}/${this.config.consumer.maxRetries}): ${reason}. Scheduling retry.`,
      );
      this.channel.publish(
        this.config.events.retryExchange,
        this.config.events.routingKey,
        msg.content,
        {
          persistent: true,
          headers: { ...msg.properties.headers, [RETRY_COUNT_HEADER]: next },
          contentType: msg.properties.contentType,
          messageId: msg.properties.messageId,
          correlationId: msg.properties.correlationId,
        },
      );
    } else {
      this.logger.error(
        `Processing event ${event.id} failed permanently after ${attempts} retries: ${reason}. Routing to DLQ.`,
      );
      this.sendToDeadLetter(msg);
    }

    // Original delivery handled (re-published elsewhere) — safe to ack.
    this.channel.ack(msg);
  }

  private sendToDeadLetter(msg: ConsumeMessage): void {
    this.channel.publish(
      this.config.events.deadLetterExchange,
      msg.fields.routingKey,
      msg.content,
      {
        persistent: true,
        headers: msg.properties.headers,
        contentType: msg.properties.contentType,
        messageId: msg.properties.messageId,
        correlationId: msg.properties.correlationId,
      },
    );
  }

  private getRetryCount(msg: ConsumeMessage): number {
    const raw = msg.properties.headers?.[RETRY_COUNT_HEADER];
    const count = Number(raw);
    return Number.isFinite(count) ? count : 0;
  }

  private parse(msg: ConsumeMessage): EventMessage | null {
    try {
      return JSON.parse(msg.content.toString()) as EventMessage;
    } catch {
      return null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
  }
}
