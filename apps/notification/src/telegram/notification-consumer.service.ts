import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { ChannelWrapper } from 'amqp-connection-manager';
import {
  IdempotencyStore,
  NotificationMessage,
  RabbitMQConfig,
  RabbitMQConnectionService,
  RABBITMQ_CONFIG,
  RETRY_COUNT_HEADER,
} from '@app/common';
import { TelegramService } from './telegram.service';

/**
 * Consumes notification commands and delivers them to Telegram. Mirrors the
 * consumer's reliability model: manual ack, delayed retry queue and a DLQ for
 * poison messages, plus idempotent delivery by notification id.
 */
@Injectable()
export class NotificationConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationConsumerService.name);
  private channel!: ChannelWrapper;

  constructor(
    private readonly connection: RabbitMQConnectionService,
    private readonly telegram: TelegramService,
    private readonly idempotency: IdempotencyStore,
    @Inject(RABBITMQ_CONFIG) private readonly config: RabbitMQConfig,
  ) {}

  onModuleInit(): void {
    const { notifications, consumer } = this.config;

    this.channel = this.connection.createChannel({
      name: 'notification:consume',
      json: false,
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(notifications.exchange, 'topic', { durable: true });
        await channel.assertQueue(notifications.queue, { durable: true });
        await channel.bindQueue(
          notifications.queue,
          notifications.exchange,
          notifications.routingKey,
        );

        await channel.assertExchange(notifications.retryExchange, 'topic', { durable: true });
        await channel.assertQueue(notifications.retryQueue, {
          durable: true,
          arguments: {
            'x-dead-letter-exchange': notifications.exchange,
            'x-message-ttl': consumer.retryDelayMs,
          },
        });
        await channel.bindQueue(
          notifications.retryQueue,
          notifications.retryExchange,
          notifications.routingKey,
        );

        await channel.assertExchange(notifications.deadLetterExchange, 'topic', { durable: true });
        await channel.assertQueue(notifications.deadLetterQueue, { durable: true });
        await channel.bindQueue(
          notifications.deadLetterQueue,
          notifications.deadLetterExchange,
          '#',
        );

        await channel.prefetch(consumer.prefetch);
        await channel.consume(notifications.queue, (msg) => this.handleMessage(msg), {
          noAck: false,
        });

        this.logger.log(`Consuming notifications from "${notifications.queue}"`);
      },
    });
  }

  private async handleMessage(msg: ConsumeMessage | null): Promise<void> {
    if (!msg) {
      return;
    }

    const notification = this.parse(msg);
    if (!notification) {
      this.logger.error('Discarding unparseable notification → DLQ');
      this.sendToDeadLetter(msg);
      this.channel.ack(msg);
      return;
    }

    try {
      if (await this.idempotency.isProcessed(notification.id)) {
        this.logger.warn(`Duplicate notification ${notification.id} ignored`);
        this.channel.ack(msg);
        return;
      }

      await this.telegram.sendMessage(notification.text, notification.chatId);
      await this.idempotency.markProcessed(notification.id);

      this.channel.ack(msg);
      this.logger.log(
        `Notification ${notification.id} delivered (event ${notification.sourceEventId})`,
      );
    } catch (error) {
      this.handleFailure(msg, notification, error);
    }
  }

  private handleFailure(
    msg: ConsumeMessage,
    notification: NotificationMessage,
    error: unknown,
  ): void {
    const attempts = this.getRetryCount(msg);
    const reason = (error as Error)?.message ?? String(error);

    if (attempts < this.config.consumer.maxRetries) {
      const next = attempts + 1;
      this.logger.warn(
        `Delivery of notification ${notification.id} failed (attempt ${next}/${this.config.consumer.maxRetries}): ${reason}. Scheduling retry.`,
      );
      this.channel.publish(
        this.config.notifications.retryExchange,
        this.config.notifications.routingKey,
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
        `Delivery of notification ${notification.id} failed permanently after ${attempts} retries: ${reason}. Routing to DLQ.`,
      );
      this.sendToDeadLetter(msg);
    }

    this.channel.ack(msg);
  }

  private sendToDeadLetter(msg: ConsumeMessage): void {
    this.channel.publish(
      this.config.notifications.deadLetterExchange,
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

  private parse(msg: ConsumeMessage): NotificationMessage | null {
    try {
      return JSON.parse(msg.content.toString()) as NotificationMessage;
    } catch {
      return null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
  }
}
