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
import { StepUpDto } from './dto/account.dto.js';
import { CredentialsDto, LoginDto } from './dto/credentials.dto.js';
import { LoginAttemptsService } from './login-attempts.service.js';
import { TotpService } from './totp.service.js';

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
    private readonly attempts: LoginAttemptsService,
    private readonly totp: TotpService,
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

  async login({ email, password, code }: LoginDto): Promise<Tokens> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    await this.verifyCredentials(email, user, password, code);
    return this.issueTokens(user!, randomUUID());
  }

  // Nhập lại mật khẩu (và mã 2FA) để nhận access token cho thao tác nhạy cảm.
  async stepUp(userId: string, dto: StepUpDto): Promise<string> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    await this.verifyCredentials(user.email, user, dto.password, dto.code);
    return this.signAccessToken(user, Math.floor(Date.now() / 1000));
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
      // Thu hồi cả family, để token mới nhất cũng hết tác dụng.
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
    return { accessToken: await this.signAccessToken(user), refreshToken };
  }

  private signAccessToken(user: User, stepUpAt?: number): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      role: user.role,
      ...(stepUpAt !== undefined && { stepUpAt }),
    };
    return this.jwt.signAsync(payload);
  }

  // Dùng chung cho đăng nhập và step-up, nên cả hai đều được chống dò.
  private async verifyCredentials(
    email: string,
    user: User | null,
    password: string,
    code: string | undefined,
  ): Promise<void> {
    // Đếm trước khi kiểm tra: gửi 100 request cùng lúc cũng không lách được.
    await this.attempts.register(email);

    const hash = user?.passwordHash ?? (await this.dummyHash);
    const ok = await argon2.verify(hash, password).catch(() => false);
    // Cùng một thông báo, để không lộ email nào đã đăng ký.
    if (!user || !ok) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    if (user.totpEnabledAt) {
      if (!code) {
        // Frontend dựa vào code này để hiện ô nhập mã 6 số.
        throw new UnauthorizedException({
          statusCode: 401,
          code: 'TOTP_REQUIRED',
          message: 'Cần mã xác thực 2 bước',
        });
      }
      if (!(await this.totp.consumeCode(user, code))) {
        throw new UnauthorizedException('Mã xác thực không đúng');
      }
    }

    // Chỉ xoá bộ đếm khi qua hết các bước. Nếu xoá ngay sau khi đúng mật khẩu,
    // kẻ biết mật khẩu sẽ dò được mã 6 số không giới hạn.
    await this.attempts.clear(email);
  }
}
