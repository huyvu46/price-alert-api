import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CredentialsDto {
  // Chuẩn hoá để "A@x.com" và "a@x.com " là cùng một tài khoản.
  @ApiProperty({ example: 'demo@example.com' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email: string;

  // Giới hạn trên để không ai gửi mật khẩu vài MB bắt server băm.
  @ApiProperty({ example: 'demo-password' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}

export class LoginDto extends CredentialsDto {
  @ApiPropertyOptional({ description: 'Mã 6 số, chỉ cần khi đã bật 2FA' })
  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'code phải gồm 6 chữ số' })
  code?: string;
}
