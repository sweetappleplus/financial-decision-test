/**
 * Canonical envelope exchanged over RabbitMQ between the Producer and Consumer.
 *
 * The envelope is intentionally transport-agnostic: it carries a stable unique
 * `id` (used for idempotency / deduplication) plus metadata that lets any
 * consumer reason about ordering, tracing and retries without unpacking the
 * domain `payload`.
 */
export interface EventMessage<TPayload = Record<string, unknown>> {
  /** Unique event identifier (UUID v4). Used to guarantee idempotent processing. */
  id: string;

  /** Domain event type, e.g. "user.registered", "order.created". */
  type: string;

  /** Arbitrary, JSON-serialisable domain payload. */
  payload: TPayload;

  /** ISO-8601 timestamp of when the event was produced. */
  occurredAt: string;

  /** Correlation id to trace a single logical flow across services. */
  correlationId?: string;

  /** Free-form metadata (source service, version, etc.). */
  metadata?: Record<string, unknown>;
}
