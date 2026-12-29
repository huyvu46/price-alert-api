import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Alert as AlertRow } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Alert } from './alert.entity.js';
import { CreateAlertDto } from './dto/create-alert.dto.js';
import { UpdateAlertDto } from './dto/update-alert.dto.js';

const MAX_ALERTS = 50;

// Đổi một dòng trong database thành dữ liệu trả về cho client:
// bỏ các cột nội bộ, đổi Decimal thành number.
function toAlert(row: AlertRow): Alert {
  const { userId: _userId, armed: _armed, cycle: _cycle, ...rest } = row;
  return { ...rest, threshold: row.threshold.toNumber() };
}

@Injectable()
export class AlertsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateAlertDto): Promise<Alert> {
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;

      const count = await tx.alert.count({ where: { userId } });

      if (count >= MAX_ALERTS) {
        throw new ConflictException(
          `Mỗi tài khoản chỉ tạo được ${MAX_ALERTS} cảnh báo`,
        );
      }
      return tx.alert.create({ data: { ...dto, userId } });
    });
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
      // Sửa cảnh báo thì theo dõi lại từ đầu.
      data: { ...dto, active: true, armed: true },
    });

    return toAlert(row);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id); // không có thì ném lỗi 404
    await this.prisma.alert.delete({ where: { id, userId } });
  }
}
