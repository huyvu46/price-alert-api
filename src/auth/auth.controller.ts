import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import type { AuthUser } from './auth-user.js';
import { AuthService, REFRESH_TOKEN_TTL_MS, Tokens } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { StepUpDto } from './dto/account.dto.js';
import { AccessTokenDto } from './dto/auth-response.dto.js';
import { CredentialsDto, LoginDto } from './dto/credentials.dto.js';
import { Public } from './public.decorator.js';

const REFRESH_COOKIE = 'refresh_token';

const cookieOptions = (): CookieOptions => ({
  httpOnly: true, // JavaScript không đọc được, giảm thiệt hại khi có XSS
  // Chỉ gửi qua HTTPS. COOKIE_SECURE=false để chạy thử bản đóng gói ở localhost.
  secure:
    process.env.NODE_ENV === 'production' &&
    process.env.COOKIE_SECURE !== 'false',
  sameSite: 'strict', // site khác không gửi kèm được, chống CSRF
  path: '/auth', // chỉ gửi cho các API /auth, không gửi cho /alerts
});

@ApiTags('auth')
// Các API này tốn CPU (argon2) và hay bị dò, nên giới hạn chặt hơn.
@Throttle({ default: { ttl: 60_000, limit: 10 } })
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  async register(
    @Body() dto: CredentialsDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenDto> {
    return this.send(res, await this.authService.register(dto));
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenDto> {
    return this.send(res, await this.authService.login(dto));
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenDto> {
    return this.send(res, await this.authService.refresh(this.readCookie(req)));
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.authService.logout(this.readCookie(req));
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
  }

  @ApiBearerAuth()
  @Post('step-up')
  @HttpCode(200)
  async stepUp(
    @CurrentUser() user: AuthUser,
    @Body() dto: StepUpDto,
  ): Promise<AccessTokenDto> {
    return { accessToken: await this.authService.stepUp(user.id, dto) };
  }

  private readCookie(req: Request): string | undefined {
    const value: unknown = req.cookies?.[REFRESH_COOKIE];
    return typeof value === 'string' ? value : undefined;
  }

  // Access token trả trong body, refresh token đặt trong cookie httpOnly.
  private send(res: Response, tokens: Tokens): AccessTokenDto {
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...cookieOptions(),
      maxAge: REFRESH_TOKEN_TTL_MS,
    });
    return { accessToken: tokens.accessToken };
  }
}
