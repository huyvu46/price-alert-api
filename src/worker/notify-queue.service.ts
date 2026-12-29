import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { reportError } from '../logging/report-error.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const NOTIFY_QUEUE = 'notify';
export const NOTIFY_PRODUCER = Symbol('NOTIFY_PRODUCER');

export interface NotifyJob {
  notificationId: string;
}

const SWEEP_INTERVAL_MS = 30_000;

@Injectable()
export class NotifyQueueService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(NotifyQueueService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(NOTIFY_PRODUCER) private readonly queue: Queue<NotifyJob>,
    private readonly prisma: PrismaService,
  ) {
    queue.on('error', (e) => this.logger.warn(`Queue: ${e.message}`));
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      this.sweep().catch((e: unknown) => reportError(this.logger, e));
    }, SWEEP_INTERVAL_MS);
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.queue.close();
  }

  async enqueue(notificationIds: string[]): Promise<void> {
    await this.queue.addBulk(
      notificationIds.map((notificationId) => ({
        name: 'send',
        data: { notificationId },
        opts: {
          // Cùng jobId thì BullMQ bỏ qua, nên thêm hai lần cũng chỉ có một job.
          jobId: `notify-${notificationId}`,
          attempts: 7,
          // Chờ 2s, 4s, 8s... giữa các lần thử lại.
          backoff: {
            type: 'exponential',
            delay: Number(process.env.NOTIFY_BACKOFF_MS ?? 2000),
          },
          removeOnComplete: 1000,
          removeOnFail: 5000, // giữ lại job hỏng để xem (dead-letter)
        },
      })),
    );
  }

  // Lưới an toàn: thông báo đã lưu vào database nhưng chưa vào được hàng đợi
  // (server chết giữa chừng, Redis sập) thì đưa vào lại.
  async sweep(): Promise<void> {
    const rows = await this.prisma.notification.findMany({
      where: {
        status: 'PENDING',
        createdAt: { lt: new Date(Date.now() - SWEEP_INTERVAL_MS) },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
    if (rows.length > 0) await this.enqueue(rows.map((row) => row.id));
  }
}
