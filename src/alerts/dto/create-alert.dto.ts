import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  Matches,
  Max,
} from 'class-validator';
import { AlertDirection } from '../../generated/prisma/enums.js';

export class CreateAlertDto {
  @ApiProperty({ example: 'BTCUSDT' })
  @Matches(/^[A-Z0-9]{5,20}$/, {
    message: 'symbol phải viết hoa, ví dụ BTCUSDT',
  })
  symbol: string;

  @ApiProperty({ example: 120000 })
  // Khớp với cột DECIMAL(20,8): 12 chữ số nguyên, 8 chữ số lẻ.
  @IsNumber({ maxDecimalPlaces: 8 })
  @IsPositive()
  @Max(999_999_999_999)
  threshold: number;

  @ApiProperty({ enum: AlertDirection, enumName: 'AlertDirection' })
  @IsEnum(AlertDirection)
  direction: AlertDirection;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  repeat?: boolean;
}
