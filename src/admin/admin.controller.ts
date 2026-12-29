import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags, OmitType } from '@nestjs/swagger';
import { MeDto } from '../auth/dto/auth-response.dto.js';
import { Roles } from '../auth/roles.decorator.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

export class AdminUserDto extends OmitType(MeDto, ['telegramLinked']) {
  @ApiProperty()
  alertCount: number;
}

@ApiBearerAuth()
@ApiTags('admin')
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('users')
  async users(): Promise<AdminUserDto[]> {
    // select từng trường, để passwordHash không bao giờ lọt ra ngoài.
    const rows = await this.prisma.user.findMany({
      select: {
        id: true,
        email: true,
        role: true,
        totpEnabledAt: true,
        _count: { select: { alerts: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map(({ _count, totpEnabledAt, ...user }) => ({
      ...user,
      totpEnabled: totpEnabledAt !== null,
      alertCount: _count.alerts,
    }));
  }
}
