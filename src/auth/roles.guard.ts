import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotImplementedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthUser } from './auth-user.js';
import { Role } from '../generated/prisma/enums.js';
import { ROLES_KEY } from './roles.decorator.js';

// Trả lời câu hỏi "bạn có được phép không?". Chạy sau JwtAuthGuard.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!roles) return true; // API không yêu cầu vai trò nào

    const { user } = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();

    // BÀI TẬP 2: trả về true nếu user có vai trò nằm trong roles, ngược lại
    // trả về false (Nest tự đổi thành lỗi 403). Lưu ý user có thể undefined.
    return user !== undefined && roles.includes(user.role);
  }
}
