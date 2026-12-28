import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AccessTokenPayload } from './auth-user.js';
import { CredentialsDto } from './dto/credentials.dto.js';
import { MeDto } from './dto/auth-response.dto.js';

export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

// Refresh token là 32 byte ngẫu nhiên nên SHA-256 là đủ. Mật khẩu do người
// đặt, dễ đoán hơn nhiều, nên phải băm chậm bằng argon2.
const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  // Mã băm giả để login tốn thời gian như nhau dù email có tồn tại hay không.
  private readonly dummyHash = argon2.hash(randomUUID());

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register({ email, password }: CredentialsDto): Promise<Tokens> {
    const passwordHash = await argon2.hash(password);
    try {
      const user = await this.prisma.user.create({
        data: { email, passwordHash },
      });
      return await this.issueTokens(user, randomUUID());
    } catch (error) {
      // P2002: vi phạm unique. Để database chặn trùng email, vì tự kiểm tra
      // trước rồi mới tạo sẽ hở khi hai request đến cùng lúc.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email đã được dùng');
      }
      throw error;
    }
  }

  async login({ email, password }: CredentialsDto): Promise<Tokens> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    const hash = user?.passwordHash ?? (await this.dummyHash);
    const ok = await argon2.verify(hash, password).catch(() => false);
    // Cùng một thông báo, để không lộ email nào đã đăng ký.
    if (!user || !ok) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }
    return this.issueTokens(user, randomUUID());
  }

  async refresh(refreshToken: string | undefined): Promise<Tokens> {
    if (!refreshToken) throw new UnauthorizedException();
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
      include: { user: true },
    });
    if (!row || row.revokedAt || row.expiresAt <= new Date()) {
      throw new UnauthorizedException();
    }

    // Đánh dấu "đã dùng" bằng một câu UPDATE có điều kiện. Hai request cùng
    // gửi một token thì chỉ một request nhận được count = 1.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: row.id, usedAt: null, revokedAt: null },
      data: { usedAt: new Date() },
    });
    if (count === 0) {
      // Token này đã dùng rồi mà lại được gửi lên: có thể đã bị đánh cắp.
      // BÀI TẬP 3: thu hồi cả family trước khi trả 401, để token mới nhất
      // (đang nằm trong tay kẻ trộm hoặc nạn nhân) cũng hết tác dụng.
      // Gợi ý: xem hàm logout() bên dưới.
      await this.revokeFamily(row.familyId);
      throw new UnauthorizedException();
    }
    return this.issueTokens(row.user, row.familyId);
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
    });
    if (row) await this.revokeFamily(row.familyId);
  }

  async me(userId: string): Promise<MeDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true },
    });
    if (!user) throw new UnauthorizedException();
    return user;
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issueTokens(user: User, familyId: string): Promise<Tokens> {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });
    const payload: AccessTokenPayload = { sub: user.id, role: user.role };
    return { accessToken: await this.jwt.signAsync(payload), refreshToken };
  }
}
