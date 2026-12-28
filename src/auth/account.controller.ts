import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AccountService } from './account.service.js';
import type { AuthUser } from './auth-user.js';
import { CurrentUser } from './current-user.decorator.js';
import {
  ChangeEmailDto,
  TotpCodeDto,
  TotpSetupDto,
} from './dto/account.dto.js';
import { MeDto } from './dto/auth-response.dto.js';
import { RequireStepUp } from './step-up.decorator.js';

@ApiBearerAuth()
@ApiTags('account')
@Controller('auth/me')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get()
  me(@CurrentUser() user: AuthUser): Promise<MeDto> {
    return this.account.me(user.id);
  }

  @RequireStepUp()
  @Patch('email')
  @HttpCode(204)
  changeEmail(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangeEmailDto,
  ): Promise<void> {
    return this.account.changeEmail(user.id, dto.email);
  }

  @RequireStepUp()
  @Delete()
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser): Promise<void> {
    return this.account.remove(user.id);
  }

  // Bật 2FA cũng cần step-up: nếu không, kẻ lấy được access token có thể gắn
  // app của họ vào và khoá chủ tài khoản ở ngoài.
  @RequireStepUp()
  @Post('2fa/setup')
  @HttpCode(200)
  setupTotp(@CurrentUser() user: AuthUser): Promise<TotpSetupDto> {
    return this.account.setupTotp(user.id);
  }

  @RequireStepUp()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('2fa/enable')
  @HttpCode(204)
  enableTotp(
    @CurrentUser() user: AuthUser,
    @Body() dto: TotpCodeDto,
  ): Promise<void> {
    return this.account.enableTotp(user.id, dto.code);
  }

  @RequireStepUp()
  @Post('2fa/disable')
  @HttpCode(204)
  disableTotp(@CurrentUser() user: AuthUser): Promise<void> {
    return this.account.disableTotp(user.id);
  }
}
