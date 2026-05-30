import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { TelegramService } from './telegram.service';
import { TelegramConfig } from '../config/telegram.config';

const buildConfigService = (config: TelegramConfig): ConfigService =>
  ({ getOrThrow: () => config }) as unknown as ConfigService;

describe('TelegramService', () => {
  it('does not call the API in dry-run mode', async () => {
    const http = { post: jest.fn() } as unknown as HttpService;
    const service = new TelegramService(
      http,
      buildConfigService({ botToken: '', defaultChatId: '1', apiBaseUrl: 'x', dryRun: true }),
    );

    await service.sendMessage('hello');
    expect(http.post).not.toHaveBeenCalled();
  });

  it('posts to the Telegram sendMessage endpoint when configured', async () => {
    const post = jest.fn().mockReturnValue(of({ data: { ok: true } }));
    const http = { post } as unknown as HttpService;
    const service = new TelegramService(
      http,
      buildConfigService({
        botToken: 'TOKEN',
        defaultChatId: '42',
        apiBaseUrl: 'https://api.telegram.org',
        dryRun: false,
      }),
    );

    await service.sendMessage('hello', '123');

    expect(post).toHaveBeenCalledWith(
      'https://api.telegram.org/botTOKEN/sendMessage',
      expect.objectContaining({ chat_id: '123', text: 'hello', parse_mode: 'Markdown' }),
    );
  });

  it('falls back to the default chat id', async () => {
    const post = jest.fn().mockReturnValue(of({ data: { ok: true } }));
    const http = { post } as unknown as HttpService;
    const service = new TelegramService(
      http,
      buildConfigService({
        botToken: 'TOKEN',
        defaultChatId: '42',
        apiBaseUrl: 'https://api.telegram.org',
        dryRun: false,
      }),
    );

    await service.sendMessage('hello');
    expect(post).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ chat_id: '42' }),
    );
  });

  it('wraps Telegram API errors with a descriptive message', async () => {
    const post = jest
      .fn()
      .mockReturnValue(
        throwError(() => ({ response: { data: { description: 'chat not found' } } })),
      );
    const http = { post } as unknown as HttpService;
    const service = new TelegramService(
      http,
      buildConfigService({
        botToken: 'TOKEN',
        defaultChatId: '42',
        apiBaseUrl: 'https://api.telegram.org',
        dryRun: false,
      }),
    );

    await expect(service.sendMessage('hello', '1')).rejects.toThrow('chat not found');
  });
});
