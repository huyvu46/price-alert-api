import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { NotificationStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

const PAGE_SIZE = 20;

export class NotificationsQueryDto {
  @ApiPropertyOptional({ description: 'nextCursor của trang trước' })
  @IsOptional()
  @IsUUID()
  cursor?: string;
}

export class NotificationDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  alertId: string | null;

  @ApiProperty()
  message: string;

  @ApiProperty({ enum: NotificationStatus, enumName: 'NotificationStatus' })
  status: NotificationStatus;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ type: Date, nullable: true })
  sentAt: Date | null;
}

export class NotificationPageDto {
  @ApiProperty({ type: [NotificationDto] })
  items: NotificationDto[];

  @ApiProperty({ type: String, nullable: true })
  nextCursor: string | null;
}

@ApiBearerAuth()
@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  // Phân trang bằng cursor: có thông báo mới chen vào đầu thì trang sau cũng
  // không bị lặp hay sót, khác với OFFSET.
  @Get()
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query() { cursor }: NotificationsQueryDto,
  ): Promise<NotificationPageDto> {
    const rows = await this.prisma.notification.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        alertId: true,
        message: true,
        status: true,
        createdAt: true,
        sentAt: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: PAGE_SIZE + 1, // lấy dư một dòng để biết còn trang sau không
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    const items = rows.slice(0, PAGE_SIZE);
    const hasMore = rows.length > PAGE_SIZE;
    return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
  }
}
