import { Module } from '@nestjs/common';
import { TelegramLinkService } from './telegram-link.service.js';
import { TelegramClient } from './telegram.client.js';
import { TelegramController } from './telegram.controller.js';

@Module({
  controllers: [TelegramController],
  providers: [TelegramClient, TelegramLinkService],
  exports: [TelegramClient, TelegramLinkService],
})
export class TelegramModule {}
