import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  AmqpConnectionManager,
  ChannelWrapper,
  connect,
  CreateChannelOpts,
} from 'amqp-connection-manager';
import { RABBITMQ_CONFIG } from './rabbitmq.constants';
import { RabbitMQConfig } from '../config/rabbitmq.config';

/**
 * Owns a single, auto-reconnecting AMQP connection shared by the whole process.
 *
 * `amqp-connection-manager` transparently re-establishes the TCP connection and
 * re-runs each channel's `setup` (topology assertions) after a broker restart or
 * a transient network blip — which is exactly the "retry on temporary connection
 * errors" requirement. Individual concerns (publishing, consuming) create their
 * own confirm channel on top of this connection via {@link createChannel}.
 */
@Injectable()
export class RabbitMQConnectionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMQConnectionService.name);
  private connection!: AmqpConnectionManager;

  constructor(@Inject(RABBITMQ_CONFIG) private readonly config: RabbitMQConfig) {}

  onModuleInit(): void {
    this.connection = connect([this.config.url], {
      heartbeatIntervalInSeconds: 15,
      reconnectTimeInSeconds: 5,
    });

    this.connection.on('connect', () => this.logger.log('Connected to RabbitMQ'));
    this.connection.on('disconnect', ({ err }) =>
      this.logger.warn(`Disconnected from RabbitMQ: ${err?.message ?? 'unknown reason'}`),
    );
    this.connection.on('connectFailed', ({ err }) =>
      this.logger.error(`Failed to connect to RabbitMQ: ${err?.message ?? 'unknown reason'}`),
    );
  }

  /**
   * Create a managed (confirm) channel. The `setup` callback declares the
   * topology and is re-invoked automatically on every reconnect.
   */
  createChannel(opts: CreateChannelOpts): ChannelWrapper {
    return this.connection.createChannel(opts);
  }

  async onModuleDestroy(): Promise<void> {
    await this.connection?.close();
    this.logger.log('RabbitMQ connection closed');
  }
}
