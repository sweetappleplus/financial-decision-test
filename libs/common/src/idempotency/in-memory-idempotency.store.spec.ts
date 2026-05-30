import { InMemoryIdempotencyStore } from './in-memory-idempotency.store';

describe('InMemoryIdempotencyStore', () => {
  let store: InMemoryIdempotencyStore;

  afterEach(() => store?.onModuleDestroy());

  it('reports an unseen id as not processed', async () => {
    store = new InMemoryIdempotencyStore();
    await expect(store.isProcessed('a')).resolves.toBe(false);
  });

  it('marks and recognises a processed id', async () => {
    store = new InMemoryIdempotencyStore();
    await store.markProcessed('a');
    await expect(store.isProcessed('a')).resolves.toBe(true);
  });

  it('expires entries after the TTL', async () => {
    store = new InMemoryIdempotencyStore(0); // immediately-expiring TTL
    await store.markProcessed('a');
    await expect(store.isProcessed('a')).resolves.toBe(false);
  });
});
