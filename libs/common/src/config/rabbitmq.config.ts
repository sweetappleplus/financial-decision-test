/**
 * Strongly-typed RabbitMQ topology / tuning resolved once from the environment.
 * Keeping this in `libs/common` guarantees every service agrees on exchange,
 * queue and routing-key names — the contract of the message bus.
 */
export interface RabbitMQConfig {
  url: string;

  events: {
    exchange: string;
    queue: string;
    routingKey: string;
    /** Dead-letter / retry topology derived from the queue name. */
    retryExchange: string;
    retryQueue: string;
    deadLetterExchange: string;
    deadLetterQueue: string;
  };

  notifications: {
    exchange: string;
    queue: string;
    routingKey: string;
    retryExchange: string;
    retryQueue: string;
    deadLetterExchange: string;
    deadLetterQueue: string;
  };

  consumer: {
    prefetch: number;
    maxRetries: number;
    retryDelayMs: number;
  };

  producer: {
    publishRetries: number;
    publishRetryDelayMs: number;
  };
}

const int = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const rabbitmqConfig = (): { rabbitmq: RabbitMQConfig } => {
  const eventsExchange = process.env.RABBITMQ_EVENTS_EXCHANGE ?? 'events.exchange';
  const eventsQueue = process.env.RABBITMQ_EVENTS_QUEUE ?? 'events.queue';
  const notificationsExchange =
    process.env.RABBITMQ_NOTIFICATIONS_EXCHANGE ?? 'notifications.exchange';
  const notificationsQueue = process.env.RABBITMQ_NOTIFICATIONS_QUEUE ?? 'notifications.queue';

  return {
    rabbitmq: {
      url: process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672',
      events: {
        exchange: eventsExchange,
        queue: eventsQueue,
        routingKey: process.env.RABBITMQ_EVENTS_ROUTING_KEY ?? 'event.created',
        retryExchange: `${eventsExchange}.retry`,
        retryQueue: `${eventsQueue}.retry`,
        deadLetterExchange: `${eventsExchange}.dlx`,
        deadLetterQueue: `${eventsQueue}.dlq`,
      },
      notifications: {
        exchange: notificationsExchange,
        queue: notificationsQueue,
        routingKey: process.env.RABBITMQ_NOTIFICATIONS_ROUTING_KEY ?? 'notification.send',
        retryExchange: `${notificationsExchange}.retry`,
        retryQueue: `${notificationsQueue}.retry`,
        deadLetterExchange: `${notificationsExchange}.dlx`,
        deadLetterQueue: `${notificationsQueue}.dlq`,
      },
      consumer: {
        prefetch: int(process.env.RABBITMQ_PREFETCH, 10),
        maxRetries: int(process.env.CONSUMER_MAX_RETRIES, 3),
        retryDelayMs: int(process.env.CONSUMER_RETRY_DELAY_MS, 5000),
      },
      producer: {
        publishRetries: int(process.env.PRODUCER_PUBLISH_RETRIES, 5),
        publishRetryDelayMs: int(process.env.PRODUCER_PUBLISH_RETRY_DELAY_MS, 500),
      },
    },
  };
};
