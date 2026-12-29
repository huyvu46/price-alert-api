import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PricesModule } from '../prices/prices.module.js';
import { redisUrl } from '../redis/redis.module.js';
import { TelegramModule } from '../telegram/telegram.module.js';
import { AlertMatcherService } from './alert-matcher.service.js';
import { NOTIFY_QUEUE, NotifyQueueService } from './notify-queue.service.js';
import { NotifyProcessor } from './notify.processor.js';
import { PriceIngestService } from './price-ingest.service.js';
import { TelegramPollerService } from './telegram-poller.service.js';

@Module({
  imports: [
    PricesModule,
    TelegramModule,
    BullModule.forRootAsync({
      useFactory: () => {
        const url = new URL(redisUrl());
        return {
          connection: {
            host: url.hostname,
            port: Number(url.port || 6379),
            username: url.username || undefined,
            password: decodeURIComponent(url.password) || undefined,
            db: Number(url.pathname.slice(1) || 0),
            ...(url.protocol === 'rediss:' && { tls: {} }),
          },
        };
      },
    }),
    BullModule.registerQueue({ name: NOTIFY_QUEUE }),
  ],
  providers: [
    AlertMatcherService,
    NotifyQueueService,
    NotifyProcessor,
    PriceIngestService,
    TelegramPollerService,
  ],
})
export class WorkerModule {}
