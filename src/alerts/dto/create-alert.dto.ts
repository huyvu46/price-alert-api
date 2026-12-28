import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  Matches,
} from 'class-validator';
import { AlertDirection } from '../alert.entity.js';

export class CreateAlertDto {
  @ApiProperty({ example: 'BTCUSDT' })
  @Matches(/^[A-Z0-9]{5,20}$/, {
    message: 'symbol phải viết hoa, ví dụ BTCUSDT',
  })
  symbol: string;

  @ApiProperty({ example: 120000 })
  @IsNumber()
  @IsPositive()
  threshold: number;

  @ApiProperty({ enum: AlertDirection, enumName: 'AlertDirection' })
  @IsEnum(AlertDirection)
  direction: AlertDirection;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  repeat?: boolean;
}
