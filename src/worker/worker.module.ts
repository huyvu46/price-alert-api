import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { Queue } from 'bullmq';
import { PricesModule } from '../prices/prices.module.js';
import { redisUrl } from '../redis/redis.module.js';
import { TelegramModule } from '../telegram/telegram.module.js';
import { AlertMatcherService } from './alert-matcher.service.js';
import {
  NOTIFY_PRODUCER,
  NOTIFY_QUEUE,
  NotifyQueueService,
} from './notify-queue.service.js';
import type { NotifyJob } from './notify-queue.service.js';
import { NotifyProcessor } from './notify.processor.js';
import { PriceIngestService } from './price-ingest.service.js';
import { TelegramPollerService } from './telegram-poller.service.js';

function redisConnection() {
  const url = new URL(redisUrl());
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username || undefined,
    password: decodeURIComponent(url.password) || undefined,
    db: Number(url.pathname.slice(1) || 0),
    ...(url.protocol === 'rediss:' && { tls: {} }),
  };
}

@Module({
  imports: [
    PricesModule,
    TelegramModule,
    // Kết nối cho worker: mất Redis thì chờ đến khi có lại.
    BullModule.forRootAsync({
      useFactory: () => ({ connection: redisConnection() }),
    }),
    // Không truyền queue nào: chỉ bật phần quét @Processor. Queue để thêm job
    // được tạo riêng bên dưới, vì cần kết nối khác.
    BullModule.registerQueue(),
  ],
  providers: [
    AlertMatcherService,
    {
      provide: NOTIFY_PRODUCER,
      // Bên thêm job: mất Redis thì báo lỗi ngay, không đứng chờ làm nghẽn việc
      // xử lý giá. Thông báo vẫn nằm trong database, sweep() sẽ đưa vào lại.
      useFactory: () =>
        new Queue<NotifyJob>(NOTIFY_QUEUE, {
          connection: { ...redisConnection(), enableOfflineQueue: false },
        }),
    },
    NotifyQueueService,
    NotifyProcessor,
    PriceIngestService,
    TelegramPollerService,
  ],
})
export class WorkerModule {}
