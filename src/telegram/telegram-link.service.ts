import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { REDIS } from '../redis/redis.module.js';
import { TelegramClient } from './telegram.client.js';

const LINK_TTL_SECONDS = 10 * 60;
const linkKey = (code: string) => `telegram-link:${code}`;

// Liên kết tài khoản với Telegram: user mở link có mã dùng một lần, bot nhận
// được mã đó thì biết chat này là của user nào. User không tự nhập chat id
// được, nên không thể bắt bot nhắn cho người khác.
@Injectable()
export class TelegramLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: TelegramClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async createLink(userId: string): Promise<string> {
    if (!this.telegram.configured) {
      throw new ServiceUnavailableException('Chưa cấu hình TELEGRAM_BOT_TOKEN');
    }
    const username = await this.telegram.getUsername();
    const code = randomBytes(16).toString('base64url');
    await this.redis.set(linkKey(code), userId, 'EX', LINK_TTL_SECONDS);
    return `https://t.me/${username}?start=${code}`;
  }

  // GETDEL đọc và xoá trong một lệnh, nên mã chỉ dùng được một lần.
  async confirm(code: string, chatId: string): Promise<boolean> {
    const userId = await this.redis.getdel(linkKey(code));
    if (!userId) return false;
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId },
      data: { telegramChatId: chatId },
    });
    return count === 1;
  }

  async unlink(userId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId },
      data: { telegramChatId: null },
    });
  }
}
