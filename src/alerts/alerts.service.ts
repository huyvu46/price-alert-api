import { Injectable, NotFoundException } from '@nestjs/common';
import type { Alert as AlertRow } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Alert } from './alert.entity.js';
import { CreateAlertDto } from './dto/create-alert.dto.js';
import { UpdateAlertDto } from './dto/update-alert.dto.js';

// Đổi một dòng trong database thành dữ liệu trả về cho client:
// bỏ userId, đổi Decimal thành number.
function toAlert({ userId: _userId, threshold, ...rest }: AlertRow): Alert {
  return { ...rest, threshold: threshold.toNumber() };
}

@Injectable()
export class AlertsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateAlertDto): Promise<Alert> {
    const row = await this.prisma.alert.create({ data: { ...dto, userId } });
    return toAlert(row);
  }

  async findAll(userId: string): Promise<Alert[]> {
    const rows = await this.prisma.alert.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toAlert);
  }

  // Luôn lọc theo cả userId, để không đọc được cảnh báo của người khác (IDOR).
  async findOne(userId: string, id: string): Promise<Alert> {
    const row = await this.prisma.alert.findUnique({ where: { id, userId } });
    if (!row) throw new NotFoundException(`Không tìm thấy cảnh báo ${id}`);
    return toAlert(row);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateAlertDto,
  ): Promise<Alert> {
    await this.findOne(userId, id);

    const row = await this.prisma.alert.update({
      where: { userId, id },
      data: dto,
    });

    return toAlert(row);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id); // không có thì ném lỗi 404
    await this.prisma.alert.delete({ where: { id, userId } });
  }
}
