import {
  Injectable,
  NotFoundException,
  NotImplementedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Alert } from './alert.entity.js';
import { CreateAlertDto } from './dto/create-alert.dto.js';
import { UpdateAlertDto } from './dto/update-alert.dto.js';
import { urlToHttpOptions } from 'node:url';

@Injectable()
export class AlertsService {
  // Tuần 1 lưu trong bộ nhớ, tắt server là mất. Tuần 2 thay bằng PostgreSQL.
  private readonly alerts = new Map<string, Alert>();

  create(dto: CreateAlertDto): Alert {
    const alert: Alert = {
      id: randomUUID(),
      symbol: dto.symbol,
      threshold: dto.threshold,
      direction: dto.direction,
      repeat: dto.repeat ?? false,
      createdAt: new Date(),
    };
    this.alerts.set(alert.id, alert);
    return alert;
  }

  findAll(): Alert[] {
    return [...this.alerts.values()];
  }

  findOne(id: string): Alert {
    const alert = this.alerts.get(id);
    if (!alert) throw new NotFoundException(`Không tìm thấy cảnh báo ${id}`);
    return alert;
  }

  // BÀI TẬP 1: sửa các trường có trong dto, giữ nguyên id và createdAt.
  // Id không tồn tại thì trả 404. Gợi ý: findOne() đã lo việc 404.
  update(id: string, dto: UpdateAlertDto): Alert {
    const alert = this.findOne(id);
    Object.assign(alert, dto);
    return alert;
  }

  // BÀI TẬP 2: xoá cảnh báo. Id không tồn tại thì trả 404.
  remove(id: string): void {
    this.findOne(id);
    this.alerts.delete(id);
  }
}
