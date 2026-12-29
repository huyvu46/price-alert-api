import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, UnrecoverableError } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramClient, TelegramError } from '../telegram/telegram.client.js';
import { NOTIFY_QUEUE } from './notify-queue.service.js';
import type { NotifyJob } from './notify-queue.service.js';

// Telegram cho một bot gửi khoảng 30 tin/giây. Đặt 25 để không chạm giới hạn:
// job dư sẽ chờ trong hàng đợi, không bị lỗi 429. Giới hạn này tính chung cho
// mọi worker.
@Processor(NOTIFY_QUEUE, {
  concurrency: 5,
  limiter: { max: 25, duration: 1000 },
})
export class NotifyProcessor extends WorkerHost {
  private readonly logger = new Logger(NotifyProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: TelegramClient,
  ) {
    super();
  }

  // Lỗi kết nối Redis. Worker tự nối lại, ở đây chỉ ghi log.
  @OnWorkerEvent('error')
  onError(error: Error): void {
    this.logger.warn(`Worker: ${error.message}`);
  }

  // Ném lỗi thường thì BullMQ thử lại. Ném UnrecoverableError thì dừng hẳn.
  async process(job: Job<NotifyJob>): Promise<void> {
    const { notificationId } = job.data;
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
      include: { user: { select: { telegramChatId: true } } },
    });
    if (!notification) return; // user đã xoá tài khoản

    // BullMQ có thể chạy lại một job đã xong (worker chết đúng lúc chưa kịp báo
    // hoàn thành). Đã xử lý rồi thì dừng, để không gửi trùng.
    if (notification.status !== 'PENDING') return;

    try {
      await this.send(notification.user.telegramChatId, notification.message);
    } catch (error) {
      const permanent = isPermanent(error);
      const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      const message = error instanceof Error ? error.message : String(error);
      if (permanent || lastAttempt) {
        await this.prisma.notification.updateMany({
          where: { id: notificationId },
          data: { status: 'FAILED', error: message },
        });
      }
      if (permanent) throw new UnrecoverableError(message);
      throw error;
    }

    await this.prisma.notification.updateMany({
      where: { id: notificationId },
      data: { status: 'SENT', sentAt: new Date(), error: null },
    });
  }

  private async send(chatId: string | null, message: string): Promise<void> {
    if (!this.telegram.configured) {
      this.logger.log(`[chưa có TELEGRAM_BOT_TOKEN] ${message}`);
      return;
    }
    if (!chatId) throw new UnrecoverableError('User chưa liên kết Telegram');
    await this.telegram.sendMessage(chatId, message);
  }
}

// Lỗi vĩnh viễn thì thử lại bao nhiêu lần cũng vô ích.
export function isPermanent(error: unknown): boolean {
  if (error instanceof UnrecoverableError) return true;
  if (!(error instanceof TelegramError)) return false; // mất mạng, quá giờ

  // 429 là gửi quá nhanh, chờ rồi thử lại được. Lỗi 4xx khác (ví dụ 403, user
  // chặn bot) thử lại vô ích. Lỗi 5xx là Telegram đang lỗi, thử lại được.
  if (error.status >= 500) return false; // Telegram lỗi, thử lại
  if (error.status === 429) return false; // gửi quá nhanh, thử lại

  return true;
}
