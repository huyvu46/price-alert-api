import { Controller, Delete, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { TelegramLinkService } from './telegram-link.service.js';

export class TelegramLinkDto {
  @ApiProperty({
    description: 'Mở link này rồi bấm Start, hết hạn sau 10 phút',
  })
  url: string;
}

@ApiBearerAuth()
@ApiTags('account')
@Controller('auth/me/telegram')
export class TelegramController {
  constructor(private readonly links: TelegramLinkService) {}

  @Post('link')
  @HttpCode(200)
  async link(@CurrentUser() user: AuthUser): Promise<TelegramLinkDto> {
    return { url: await this.links.createLink(user.id) };
  }

  @Delete()
  @HttpCode(204)
  unlink(@CurrentUser() user: AuthUser): Promise<void> {
    return this.links.unlink(user.id);
  }
}
