import { EventMessage } from '@app/common';
import { EventProcessorService } from './event-processor.service';

describe('EventProcessorService', () => {
  const service = new EventProcessorService();

  const baseEvent: EventMessage = {
    id: 'evt-1',
    type: 'user.registered',
    payload: { userId: 1 },
    occurredAt: new Date('2026-01-01T00:00:00.000Z').toISOString(),
    correlationId: 'corr-1',
    metadata: { chatId: '999' },
  };

  it('turns an event into a notification carrying the source id and chat id', async () => {
    const notification = await service.process(baseEvent);

    expect(notification.sourceEventId).toBe('evt-1');
    expect(notification.chatId).toBe('999');
    expect(notification.correlationId).toBe('corr-1');
    expect(notification.text).toContain('user.registered');
    expect(notification.id).toBeDefined();
  });

  it('throws when the payload requests a simulated failure (drives retry/DLQ path)', async () => {
    await expect(service.process({ ...baseEvent, payload: { __fail: true } })).rejects.toThrow(
      /Simulated processing failure/,
    );
  });

  it('leaves chatId undefined when metadata has none', async () => {
    const notification = await service.process({ ...baseEvent, metadata: {} });
    expect(notification.chatId).toBeUndefined();
  });
});
