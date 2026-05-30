import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfirmChannel } from 'amqplib';
import { ChannelWrapper } from 'amqp-connection-manager';
import {
  NotificationMessage,
  RabbitMQConfig,
  RabbitMQConnectionService,
  RABBITMQ_CONFIG,
} from '@app/common';

/**
 * After an event is processed, the consumer emits a notification command onto a
 * dedicated exchange. Decoupling delivery this way keeps the Telegram concern in
 * its own independently-scalable service.
 */
@Injectable()
export class NotificationPublisherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationPublisherService.name);
  private channel!: ChannelWrapper;

  constructor(
    private readonly connection: RabbitMQConnectionService,
    @Inject(RABBITMQ_CONFIG) private readonly config: RabbitMQConfig,
  ) {}

  onModuleInit(): void {
    this.channel = this.connection.createChannel({
      name: 'consumer:notifications',
      json: true,
      setup: (channel: ConfirmChannel) =>
        channel.assertExchange(this.config.notifications.exchange, 'topic', { durable: true }),
    });
  }

  async publish(notification: NotificationMessage): Promise<void> {
    await this.channel.publish(
      this.config.notifications.exchange,
      this.config.notifications.routingKey,
      notification,
      {
        persistent: true,
        contentType: 'application/json',
        messageId: notification.id,
        correlationId: notification.correlationId,
      },
    );
    this.logger.log(
      `Queued notification ${notification.id} for event ${notification.sourceEventId}`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
  }
}
