import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../auth/public.decorator.js';

@ApiTags('health')
@SkipThrottle()
@Public()
@Controller('health')
export class HealthController {
  // Docker gọi API này để biết server đã sẵn sàng chưa.
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
