import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TotpSetupDto } from './dto/account.dto.js';
import { MeDto } from './dto/auth-response.dto.js';
import { TotpService } from './totp.service.js';

@Injectable()
export class AccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly totp: TotpService,
  ) {}

  async me(userId: string): Promise<MeDto> {
    const user = await this.getUser(userId);
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      totpEnabled: user.totpEnabledAt !== null,
      telegramLinked: user.telegramChatId !== null,
    };
  }

  // Bước 1: tạo secret, chưa bật 2FA.
  async setupTotp(userId: string): Promise<TotpSetupDto> {
    const user = await this.getUser(userId);
    const { secret, otpauthUrl, encrypted } = this.totp.createSecret(user);
    // Điều kiện totpEnabledAt: null để không ghi đè secret đang dùng.
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, totpEnabledAt: null },
      data: { totpSecret: encrypted, totpLastStep: null },
    });
    if (count === 0) throw new ConflictException('2FA đã được bật');
    return { secret, otpauthUrl };
  }

  // Bước 2: nhập đúng một mã thì mới bật, để chắc app đã lưu secret.
  async enableTotp(userId: string, code: string): Promise<void> {
    const user = await this.getUser(userId);
    if (user.totpEnabledAt) throw new ConflictException('2FA đã được bật');
    if (!(await this.totp.consumeCode(user, code))) {
      throw new BadRequestException('Mã xác thực không đúng');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpEnabledAt: new Date() },
    });
  }

  async disableTotp(userId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId },
      data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null },
    });
  }

  async changeEmail(userId: string, email: string): Promise<void> {
    try {
      await this.prisma.user.updateMany({
        where: { id: userId },
        data: { email },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email đã được dùng');
      }
      throw error;
    }
  }

  // Cảnh báo, thông báo và refresh token bị xoá theo nhờ ON DELETE CASCADE.
  async remove(userId: string): Promise<void> {
    await this.prisma.user.deleteMany({ where: { id: userId } });
  }

  // Tài khoản đã xoá nhưng access token chưa hết hạn thì trả 401.
  private async getUser(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new UnauthorizedException();
    return user;
  }
}
