import { ApiProperty } from '@nestjs/swagger';

import { AlertDirection } from '../generated/prisma/enums.js';

export class Alert {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'BTCUSDT' })
  symbol: string;

  @ApiProperty({ example: 120000 })
  threshold: number;

  @ApiProperty({ enum: AlertDirection, enumName: 'AlertDirection' })
  direction: AlertDirection;

  @ApiProperty({ description: 'true: lặp lại, false: chỉ báo một lần' })
  repeat: boolean;

  @ApiProperty({ description: 'false: đã báo xong, không theo dõi nữa' })
  active: boolean;

  @ApiProperty({ type: Date, nullable: true })
  lastTriggeredAt: Date | null;

  @ApiProperty()
  createdAt: Date;
}
