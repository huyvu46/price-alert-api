import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AlertDirection, Prisma } from '../generated/prisma/client.js';
import { reportError } from '../logging/report-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotifyQueueService } from './notify-queue.service.js';

interface FiredAlert {
  id: string;
  userId: string;
  symbol: string;
  threshold: Prisma.Decimal;
  direction: AlertDirection;
  cycle: number;
}

@Injectable()
export class AlertMatcherService {
  private readonly logger = new Logger(AlertMatcherService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifyQueue: NotifyQueueService,
  ) {}

  // Gọi mỗi khi có giá mới. Trả về số cảnh báo vừa chạm ngưỡng.
  async onPrice(symbol: string, price: string): Promise<number> {
    // Giá đã chạm ngưỡng. Prisma.sql tách tham số ra khỏi câu lệnh, nên không
    // bị SQL injection.
    const crossed = Prisma.sql`(
      (direction = 'ABOVE' AND threshold <= ${price}::numeric)
      OR (direction = 'BELOW' AND threshold >= ${price}::numeric)
    )`;

    // Cảnh báo lặp lại: giá đã quay về và qua 5 phút thì sẵn sàng báo tiếp.
    // Không có khoảng chờ này, giá dao động quanh ngưỡng sẽ nhắn liên tục.
    await this.prisma.$executeRaw`
      UPDATE alerts SET armed = true
      WHERE symbol = ${symbol} AND active AND NOT armed
        AND last_triggered_at < now() - interval '5 minutes'
        AND NOT ${crossed}`;

    // Đánh dấu "đã báo" và lưu thông báo trong cùng một transaction: hoặc có
    // cả hai, hoặc không có gì. Gửi Telegram để sau, ngoài transaction.
    const ids = await this.prisma.$transaction(async (tx) => {
      // UPDATE có điều kiện: hai worker cùng chạy thì chỉ một bên lấy được.
      const fired = await tx.$queryRaw<FiredAlert[]>`
        UPDATE alerts
        SET armed = false, active = repeat, cycle = cycle + 1,
            last_triggered_at = now()
        WHERE symbol = ${symbol} AND active AND armed AND ${crossed}
        RETURNING id, user_id AS "userId", symbol, threshold, direction, cycle`;

      const notifications = fired.map((alert) => ({
        id: randomUUID(),
        userId: alert.userId,
        alertId: alert.id,
        cycle: alert.cycle,
        message: buildMessage(alert, price),
      }));
      if (notifications.length > 0) {
        await tx.notification.createMany({ data: notifications });
      }
      return notifications.map((n) => n.id);
    });

    if (ids.length > 0) {
      this.logger.log(`${symbol} = ${price}: ${ids.length} cảnh báo`);
      // Redis lỗi thì thông báo vẫn nằm trong database, sweep() sẽ đưa vào lại.
      await this.notifyQueue
        .enqueue(ids)
        .catch((e: unknown) => reportError(this.logger, e));
    }
    return ids.length;
  }
}

function buildMessage(alert: FiredAlert, price: string): string {
  const action =
    alert.direction === 'ABOVE' ? 'đã vượt lên trên' : 'đã rơi xuống dưới';
  const current = new Prisma.Decimal(price).toFixed();
  return `🔔 ${alert.symbol} ${action} ${alert.threshold.toFixed()} (giá hiện tại ${current})`;
}
