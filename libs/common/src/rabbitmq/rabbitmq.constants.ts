/** DI token holding the resolved {@link RabbitMQConfig}. */
export const RABBITMQ_CONFIG = 'RABBITMQ_CONFIG';

/** Message header carrying the current delivery-attempt count for retry logic. */
export const RETRY_COUNT_HEADER = 'x-retry-count';
