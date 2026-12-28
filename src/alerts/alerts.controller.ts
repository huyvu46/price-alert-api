import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Alert } from './alert.entity.js';
import { AlertsService } from './alerts.service.js';
import { CreateAlertDto } from './dto/create-alert.dto.js';
import { UpdateAlertDto } from './dto/update-alert.dto.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth-user.js';

// BÀI TẬP 1: thay DEMO_USER bằng user đang đăng nhập.
// Ở cả 5 hàm: thêm tham số @CurrentUser() user: AuthUser, rồi dùng user.id.
// Import từ '../auth/current-user.decorator.js' và '../auth/auth-user.js'.
@ApiBearerAuth()
@ApiTags('alerts')
@Controller('alerts')
export class AlertsController {
  // Nest tự tạo AlertsService và truyền vào đây (dependency injection).
  constructor(private readonly alertsService: AlertsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAlertDto,
  ): Promise<Alert> {
    return this.alertsService.create(user.id, dto);
  }

  @Get()
  findAll(@CurrentUser() user: AuthUser): Promise<Alert[]> {
    return this.alertsService.findAll(user.id);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Alert> {
    return this.alertsService.findOne(user.id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAlertDto,
  ): Promise<Alert> {
    return this.alertsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.alertsService.remove(user.id, id);
  }
}
