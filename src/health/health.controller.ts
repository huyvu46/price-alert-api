import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Redis } from 'ioredis';
import { Public } from '../auth/public.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { REDIS } from '../redis/redis.module.js';

const TIMEOUT_MS = 2_000;

@ApiTags('health')
@SkipThrottle()
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  // Tiến trình còn sống. Không đụng database: database chết thì khởi động lại
  // API cũng không giúp được gì.
  @Get()
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  // Sẵn sàng phục vụ. Dịch vụ theo dõi uptime và Docker gọi API này.
  @Get('ready')
  async ready(): Promise<{ status: 'ok' }> {
    const checks = {
      database: this.prisma.$queryRaw`SELECT 1`,
      redis: this.redis.ping(),
    };
    const names = Object.keys(checks);
    const results = await Promise.allSettled(
      Object.values(checks).map((check) => withTimeout(check)),
    );
    const down = names.filter((_, i) => results[i].status === 'rejected');
    // Chỉ nêu tên phần bị hỏng, không lộ chi tiết lỗi ra ngoài.
    if (down.length > 0) {
      throw new ServiceUnavailableException({ status: 'error', down });
    }
    return { status: 'ok' };
  }
}

function withTimeout<T>(task: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
  });
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer));
}
