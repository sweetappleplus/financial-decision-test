import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { IdempotencyStore } from './idempotency.store';

/**
 * In-memory, TTL-bounded dedup store. Keeps processed ids for `ttlMs` and
 * sweeps expired entries periodically so memory stays bounded for long-running
 * processes.
 */
@Injectable()
export class InMemoryIdempotencyStore extends IdempotencyStore implements OnModuleDestroy {
  private readonly logger = new Logger(InMemoryIdempotencyStore.name);
  private readonly seen = new Map<string, number>();
  private readonly ttlMs: number;
  private readonly sweepTimer: NodeJS.Timeout;

  constructor(ttlMs = 24 * 60 * 60 * 1000) {
    super();
    this.ttlMs = ttlMs;
    this.sweepTimer = setInterval(() => this.sweep(), Math.min(ttlMs, 60 * 60 * 1000));
    // Do not keep the event loop alive solely for the sweep timer.
    this.sweepTimer.unref?.();
  }

  async isProcessed(id: string): Promise<boolean> {
    const expiresAt = this.seen.get(id);
    if (expiresAt === undefined) {
      return false;
    }
    if (expiresAt <= Date.now()) {
      this.seen.delete(id);
      return false;
    }
    return true;
  }

  async markProcessed(id: string): Promise<void> {
    this.seen.set(id, Date.now() + this.ttlMs);
  }

  private sweep(): void {
    const now = Date.now();
    let removed = 0;
    for (const [id, expiresAt] of this.seen.entries()) {
      if (expiresAt <= now) {
        this.seen.delete(id);
        removed += 1;
      }
    }
    if (removed > 0) {
      this.logger.debug(`Swept ${removed} expired idempotency keys`);
    }
  }

  onModuleDestroy(): void {
    clearInterval(this.sweepTimer);
  }
}
