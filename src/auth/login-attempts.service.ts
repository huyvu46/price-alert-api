import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export const MAX_ATTEMPTS = 5;
export const WINDOW_MS = 15 * 60 * 1000; // 15 phút

const tooManyAttempts = () =>
  new HttpException(
    'Thử sai quá nhiều lần, vui lòng thử lại sau 15 phút',
    HttpStatus.TOO_MANY_REQUESTS,
  );

@Injectable()
export class LoginAttemptsService {
  constructor(private readonly prisma: PrismaService) {}

  // Ghi nhận một lần thử. Gọi TRƯỚC khi kiểm tra mật khẩu.
  async register(email: string): Promise<void> {
    await this.prisma.loginAttempt.deleteMany({
      where: { email, startedAt: { lt: new Date(Date.now() - WINDOW_MS) } },
    });
    // Tăng bộ đếm bằng một câu lệnh, database lo việc nhiều request cùng lúc.
    const { count } = await this.prisma.loginAttempt.upsert({
      where: { email },
      create: { email, count: 1 },
      update: { count: { increment: 1 } },
    });

    // Quá giới hạn thì chặn, kể cả khi mật khẩu đúng.
    if (count > MAX_ATTEMPTS) throw tooManyAttempts();
  }

  // Đăng nhập thành công thì xoá bộ đếm.
  async clear(email: string): Promise<void> {
    await this.prisma.loginAttempt.deleteMany({ where: { email } });
  }
}
