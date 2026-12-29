import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { AdminModule } from './admin/admin.module.js';
import { AlertsModule } from './alerts/alerts.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { LoggingModule } from './logging/logging.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PricesModule } from './prices/prices.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RedisModule } from './redis/redis.module.js';
import { TelegramModule } from './telegram/telegram.module.js';
import { WorkerModule } from './worker/worker.module.js';

// Đặt RUN_WORKER=false để tiến trình này chỉ phục vụ API, còn việc nhận giá và
// gửi thông báo do một tiến trình khác lo.
const workerModules = process.env.RUN_WORKER === 'false' ? [] : [WorkerModule];

@Module({
  imports: [
    SentryModule.forRoot(),
    LoggingModule,
    PrismaModule,
    RedisModule,
    TelegramModule,
    AuthModule,
    AlertsModule,
    NotificationsModule,
    PricesModule,
    AdminModule,
    HealthModule,
    ...workerModules,
  ],
  // Báo lỗi 500 lên Sentry, rồi trả lời client như bình thường.
  providers: [{ provide: APP_FILTER, useClass: SentryGlobalFilter }],
})
export class AppModule {}
