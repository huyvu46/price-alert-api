import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { LoginAttemptsService } from './login-attempts.service.js';
import { RolesGuard } from './roles.guard.js';
import { StepUpGuard } from './step-up.guard.js';
import { TotpService } from './totp.service.js';

@Module({
  imports: [
    // Mặc định mỗi IP được 100 request/phút cho mỗi API.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_ACCESS_SECRET;
        // Thiếu secret thì dừng ngay lúc khởi động, không chạy với giá trị yếu.
        if (!secret || secret.length < 32) {
          throw new Error('JWT_ACCESS_SECRET phải dài ít nhất 32 ký tự');
        }
        return {
          secret,
          signOptions: { algorithm: 'HS256', expiresIn: '15m' },
          verifyOptions: { algorithms: ['HS256'] },
        };
      },
    }),
  ],
  controllers: [AuthController, AccountController],
  providers: [
    AuthService,
    AccountService,
    LoginAttemptsService,
    TotpService,
    // Guard toàn cục, chạy theo đúng thứ tự này cho mọi request.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: StepUpGuard },
  ],
})
export class AuthModule {}
