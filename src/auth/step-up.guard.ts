import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthUser } from './auth-user.js';
import { STEP_UP_KEY } from './step-up.decorator.js';

const STEP_UP_TTL_SECONDS = 5 * 60;

// Trả lời câu hỏi "có đúng là bạn đang ngồi đây không?".
@Injectable()
export class StepUpGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<boolean | undefined>(
      STEP_UP_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required) return true;

    const { user } = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const now = Math.floor(Date.now() / 1000);
    const stepUpAt = user?.stepUpAt;

    const fresh =
      stepUpAt !== undefined && now - stepUpAt <= STEP_UP_TTL_SECONDS;

    if (!fresh) {
      // Frontend dựa vào code này để hiện hộp nhập lại mật khẩu.
      throw new ForbiddenException({
        statusCode: 403,
        code: 'STEP_UP_REQUIRED',
        message: 'Cần nhập lại mật khẩu',
      });
    }
    return true;
  }
}
