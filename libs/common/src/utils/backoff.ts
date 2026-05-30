export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export interface RetryOptions {
  retries: number;
  /** Base delay in ms; grows exponentially with each attempt. */
  delayMs: number;
  /** Optional cap on the computed delay. */
  maxDelayMs?: number;
  /** Invoked before each retry with the attempt number (1-based) and the error. */
  onRetry?: (attempt: number, error: unknown) => void;
}

/**
 * Runs `fn`, retrying on rejection with exponential backoff. Re-throws the last
 * error once all attempts are exhausted. Used by the producer to ride out
 * transient broker/connection errors when publishing.
 */
export async function retry<T>(fn: () => Promise<T>, options: RetryOptions): Promise<T> {
  const { retries, delayMs, maxDelayMs = 30_000, onRetry } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === retries) {
        break;
      }
      onRetry?.(attempt + 1, error);
      const backoff = Math.min(delayMs * 2 ** attempt, maxDelayMs);
      await sleep(backoff);
    }
  }

  throw lastError;
}
