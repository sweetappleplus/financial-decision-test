export interface TelegramConfig {
  botToken: string;
  defaultChatId: string;
  apiBaseUrl: string;
  /** When true (no bot token configured) messages are logged instead of sent. */
  dryRun: boolean;
}

export const telegramConfig = (): { telegram: TelegramConfig } => {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
  return {
    telegram: {
      botToken,
      defaultChatId: process.env.TELEGRAM_DEFAULT_CHAT_ID?.trim() ?? '',
      apiBaseUrl: process.env.TELEGRAM_API_BASE_URL?.trim() || 'https://api.telegram.org',
      dryRun: botToken.length === 0,
    },
  };
};
