import { Injectable } from '@nestjs/common';

export class TelegramError extends Error {
  constructor(
    readonly status: number,
    description: string,
  ) {
    super(`Telegram ${status}: ${description}`);
  }
}

export interface TelegramUpdate {
  update_id: number;
  message?: { text?: string; chat: { id: number; type: string } };
}

// Lớp mỏng gọi Telegram Bot API. Không ghi URL ra log vì URL chứa token.
@Injectable()
export class TelegramClient {
  private username?: string;

  get configured(): boolean {
    return Boolean(process.env.TELEGRAM_BOT_TOKEN);
  }

  // Không dùng parse_mode, để nội dung không bị hiểu thành định dạng.
  async sendMessage(chatId: string, text: string): Promise<void> {
    await this.call('sendMessage', { chat_id: chatId, text });
  }

  async getUsername(): Promise<string> {
    this.username ??= (await this.call<{ username: string }>('getMe')).username;
    return this.username;
  }

  // Long polling: Telegram giữ request tối đa 25 giây cho đến khi có tin mới.
  getUpdates(offset: number, signal: AbortSignal): Promise<TelegramUpdate[]> {
    const body = { offset, timeout: 25, allowed_updates: ['message'] };
    return this.call('getUpdates', body, signal, 35_000);
  }

  private async call<T>(
    method: string,
    body: object = {},
    signal?: AbortSignal,
    timeoutMs = 10_000,
  ): Promise<T> {
    const base = process.env.TELEGRAM_API_URL ?? 'https://api.telegram.org';
    const timeout = AbortSignal.timeout(timeoutMs);
    const res = await fetch(
      `${base}/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      },
    );
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: T;
      description?: string;
    };
    if (!res.ok || !json.ok) {
      throw new TelegramError(res.status, json.description ?? res.statusText);
    }
    return json.result as T;
  }
}
