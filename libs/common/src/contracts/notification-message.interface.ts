/**
 * Command emitted by the Consumer after it has successfully processed an event.
 * The Notification service consumes it and delivers a Telegram message.
 */
export interface NotificationMessage {
  /** Unique notification id (UUID v4) — also used for idempotent delivery. */
  id: string;

  /** Id of the source event that triggered this notification. */
  sourceEventId: string;

  /** Telegram chat id to deliver to. Falls back to TELEGRAM_DEFAULT_CHAT_ID when empty. */
  chatId?: string;

  /** Human-readable message text (may contain Markdown). */
  text: string;

  /** Correlation id propagated from the originating event. */
  correlationId?: string;

  /** ISO-8601 timestamp of when the notification was created. */
  createdAt: string;
}
