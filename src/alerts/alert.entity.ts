import { ApiProperty } from '@nestjs/swagger';

export enum AlertDirection {
  ABOVE = 'ABOVE', // giá vượt lên trên ngưỡng
  BELOW = 'BELOW', // giá rơi xuống dưới ngưỡng
}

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

  @ApiProperty()
  createdAt: Date;
}
