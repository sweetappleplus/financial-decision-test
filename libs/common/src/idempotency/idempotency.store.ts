/**
 * Abstraction used by consumers to guarantee that a message with a given id is
 * processed at most once (deduplication). The in-memory implementation shipped
 * here is fine for a single replica / the test task; in production you would
 * bind this token to a Redis- or DB-backed store so dedup survives restarts and
 * works across horizontally-scaled replicas.
 */
export abstract class IdempotencyStore {
  /** Returns true if the id has already been marked as processed. */
  abstract isProcessed(id: string): Promise<boolean>;

  /** Marks the id as processed. */
  abstract markProcessed(id: string): Promise<void>;
}

/** DI token for {@link IdempotencyStore}. */
export const IDEMPOTENCY_STORE = IdempotencyStore;
