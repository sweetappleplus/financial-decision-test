import { randomUUID } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { EventMessage, NotificationMessage } from '@app/common';

/**
 * Encapsulates the domain logic of "processing" an event. Kept free of any
 * transport / RabbitMQ concerns (clean architecture) so it is trivially unit
 * testable and reusable.
 *
 * For the purposes of the test task the processing is simulated work that turns
 * an event into a human-readable Telegram notification. A `__fail` flag in the
 * payload lets you deterministically trigger the retry / DLQ path for testing.
 */
@Injectable()
export class EventProcessorService {
  private readonly logger = new Logger(EventProcessorService.name);

  async process(event: EventMessage): Promise<NotificationMessage> {
    if (this.shouldSimulateFailure(event)) {
      throw new Error(`Simulated processing failure for event ${event.id}`);
    }

    // ── domain work would happen here (persist, call other services, …) ──
    this.logger.debug(`Processing event ${event.id} of type "${event.type}"`);

    const chatId = this.extractChatId(event);

    return {
      id: randomUUID(),
      sourceEventId: event.id,
      chatId,
      correlationId: event.correlationId,
      text: this.renderText(event),
      createdAt: new Date().toISOString(),
    };
  }

  private shouldSimulateFailure(event: EventMessage): boolean {
    return event.payload?.['__fail'] === true;
  }

  private extractChatId(event: EventMessage): string | undefined {
    const fromMetadata = event.metadata?.['chatId'];
    return typeof fromMetadata === 'string' ? fromMetadata : undefined;
  }

  private renderText(event: EventMessage): string {
    const payload = JSON.stringify(event.payload, null, 2);
    return [
      `*New event received*`,
      `*Type:* ${event.type}`,
      `*Event id:* \`${event.id}\``,
      `*Occurred at:* ${event.occurredAt}`,
      '*Payload:*',
      '```json',
      payload,
      '```',
    ].join('\n');
  }
}
