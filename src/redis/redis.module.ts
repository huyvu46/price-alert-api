import { Global, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';

export const REDIS = Symbol('REDIS');

export const redisUrl = () =>
  process.env.REDIS_URL ?? 'redis://localhost:56379';

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      useFactory: () => {
        const redis = new Redis(redisUrl(), {
          lazyConnect: true, // chỉ kết nối khi có lệnh đầu tiên
          commandTimeout: 2000, // Redis treo thì báo lỗi, không chờ mãi
        });
        // Không có dòng này thì mất kết nối Redis sẽ làm sập cả server.
        redis.on('error', () => undefined);
        return redis;
      },
    },
  ],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}
