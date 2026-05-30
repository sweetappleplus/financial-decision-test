import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import { TelegramConfig } from '../config/telegram.config';

/**
 * Thin client over the Telegram Bot API (`sendMessage`).
 *
 * If no bot token is configured the service runs in **dry-run** mode and logs
 * the message instead of calling Telegram — this lets the whole pipeline be
 * exercised locally / in CI without real credentials.
 */
@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);
  private readonly config: TelegramConfig;

  constructor(
    private readonly http: HttpService,
    configService: ConfigService,
  ) {
    this.config = configService.getOrThrow<TelegramConfig>('telegram');
    if (this.config.dryRun) {
      this.logger.warn(
        'TELEGRAM_BOT_TOKEN not set — running in DRY-RUN mode (messages are logged)',
      );
    }
  }

  async sendMessage(text: string, chatId?: string): Promise<void> {
    const targetChat = chatId || this.config.defaultChatId;

    if (this.config.dryRun) {
      this.logger.log(`[dry-run] → chat ${targetChat || '(none)'}:\n${text}`);
      return;
    }

    if (!targetChat) {
      throw new Error('No chat id provided and TELEGRAM_DEFAULT_CHAT_ID is not configured');
    }

    const url = `${this.config.apiBaseUrl}/bot${this.config.botToken}/sendMessage`;

    try {
      await firstValueFrom(
        this.http.post(url, {
          chat_id: targetChat,
          text,
          parse_mode: 'Markdown',
          disable_web_page_preview: true,
        }),
      );
      this.logger.debug(`Telegram message delivered to chat ${targetChat}`);
    } catch (error) {
      const axiosError = error as AxiosError<{ description?: string }>;
      const description =
        axiosError.response?.data?.description ?? axiosError.message ?? 'unknown error';
      throw new Error(`Telegram API error: ${description}`);
    }
  }
}
