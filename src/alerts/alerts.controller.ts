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
import { ApiTags } from '@nestjs/swagger';
import { DEMO_USER } from '../demo-user.js';
import { Alert } from './alert.entity.js';
import { AlertsService } from './alerts.service.js';
import { CreateAlertDto } from './dto/create-alert.dto.js';
import { UpdateAlertDto } from './dto/update-alert.dto.js';

@ApiTags('alerts')
@Controller('alerts')
export class AlertsController {
  // Nest tự tạo AlertsService và truyền vào đây (dependency injection).
  constructor(private readonly alertsService: AlertsService) {}

  @Post()
  create(@Body() dto: CreateAlertDto): Promise<Alert> {
    return this.alertsService.create(DEMO_USER.id, dto);
  }

  @Get()
  findAll(): Promise<Alert[]> {
    return this.alertsService.findAll(DEMO_USER.id);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<Alert> {
    return this.alertsService.findOne(DEMO_USER.id, id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAlertDto,
  ): Promise<Alert> {
    return this.alertsService.update(DEMO_USER.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.alertsService.remove(DEMO_USER.id, id);
  }
}
