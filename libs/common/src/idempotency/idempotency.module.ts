import { Module } from '@nestjs/common';
import { IdempotencyStore } from './idempotency.store';
import { InMemoryIdempotencyStore } from './in-memory-idempotency.store';

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Binds {@link IdempotencyStore} to the in-memory implementation. The TTL is a
 * plain constructor primitive, so we wire it via a factory (Nest's DI cannot
 * resolve primitive constructor arguments). Swap this for a Redis-backed store
 * in production without touching consumers.
 */
@Module({
  providers: [
    {
      provide: IdempotencyStore,
      useFactory: (): IdempotencyStore => {
        const ttlMs = Number(process.env.IDEMPOTENCY_TTL_MS) || DEFAULT_TTL_MS;
        return new InMemoryIdempotencyStore(ttlMs);
      },
    },
  ],
  exports: [IdempotencyStore],
})
export class IdempotencyModule {}
