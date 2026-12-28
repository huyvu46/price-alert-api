import { Injectable, OnModuleInit } from '@nestjs/common';
import { Secret, TOTP } from 'otpauth';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertEncryptionKey, decrypt, encrypt } from './secret-box.js';

const buildTotp = (secret: Secret, label = '') =>
  new TOTP({
    issuer: 'Price Alert',
    label,
    secret,
    algorithm: 'SHA1', // các app như Google Authenticator hỗ trợ chắc chắn
    digits: 6,
    period: 30,
  });

@Injectable()
export class TotpService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    assertEncryptionKey();
  }

  createSecret(user: Pick<User, 'id' | 'email'>) {
    const secret = new Secret({ size: 20 });
    return {
      secret: secret.base32,
      otpauthUrl: buildTotp(secret, user.email).toString(),
      encrypted: encrypt(secret.base32, user.id),
    };
  }

  // Kiểm tra mã 6 số và "tiêu" luôn mã đó.
  async consumeCode(user: User, code: string): Promise<boolean> {
    if (!user.totpSecret) return false;
    const secret = Secret.fromBase32(decrypt(user.totpSecret, user.id));
    const totp = buildTotp(secret);

    // window: 1 chấp nhận lệch một chu kỳ (30 giây) vì đồng hồ điện thoại
    // có thể nhanh hay chậm. delta là số chu kỳ bị lệch, null là mã sai.
    const delta = totp.validate({ token: code, window: 1 });
    if (delta === null) return false;
    const step = totp.counter() + delta;

    // Mỗi mã chỉ dùng được một lần: chỉ nhận chu kỳ mới hơn lần dùng trước.
    const { count } = await this.prisma.user.updateMany({
      where: {
        id: user.id,
        OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }],
      },
      data: { totpLastStep: step },
    });
    return count === 1;
  }
}
