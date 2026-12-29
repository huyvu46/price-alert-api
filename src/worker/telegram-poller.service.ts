import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { setTimeout as sleep } from 'node:timers/promises';
import { TelegramLinkService } from '../telegram/telegram-link.service.js';
import { TelegramClient } from '../telegram/telegram.client.js';
import type { TelegramUpdate } from '../telegram/telegram.client.js';

// Nhận tin nhắn gửi cho bot. Chỉ xử lý "/start <mã liên kết>".
@Injectable()
export class TelegramPollerService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(TelegramPollerService.name);
  private readonly abort = new AbortController();
  private offset = 0;

  constructor(
    private readonly telegram: TelegramClient,
    private readonly links: TelegramLinkService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.telegram.configured) void this.run();
    else
      this.logger.warn('Chưa có TELEGRAM_BOT_TOKEN, thông báo chỉ in ra log');
  }

  onApplicationShutdown(): void {
    this.abort.abort();
  }

  private async run(): Promise<void> {
    const { signal } = this.abort;
    while (!signal.aborted) {
      try {
        for (const update of await this.telegram.getUpdates(
          this.offset,
          signal,
        )) {
          this.offset = update.update_id + 1; // báo Telegram là đã nhận
          await this.handle(update);
        }
      } catch (error) {
        if (signal.aborted) return;
        this.logger.warn(error instanceof Error ? error.message : error);
        await sleep(5_000, undefined, { signal }).catch(() => undefined);
      }
    }
  }

  private async handle({ message }: TelegramUpdate): Promise<void> {
    if (message?.chat.type !== 'private') return;
    const code = /^\/start ([\w-]{22})$/.exec(message.text ?? '')?.[1];
    if (!code) return;
    const chatId = String(message.chat.id);
    const ok = await this.links.confirm(code, chatId);
    await this.telegram.sendMessage(
      chatId,
      ok
        ? '✅ Đã liên kết. Cảnh báo giá sẽ được gửi vào đây.'
        : 'Link đã hết hạn hoặc đã dùng. Hãy tạo link mới.',
    );
  }
}
