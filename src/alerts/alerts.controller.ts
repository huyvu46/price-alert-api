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
  create(@Body() dto: CreateAlertDto): Alert {
    return this.alertsService.create(dto);
  }

  @Get()
  findAll(): Alert[] {
    return this.alertsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Alert {
    return this.alertsService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAlertDto,
  ): Alert {
    return this.alertsService.update(id, dto);
  }

  // BÀI TẬP 3: xoá xong phải trả 204 No Content, hiện đang là 200.
  // Gợi ý: decorator @HttpCode của @nestjs/common.
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string): void {
    this.alertsService.remove(id);
  }
}
