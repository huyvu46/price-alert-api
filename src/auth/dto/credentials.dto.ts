import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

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
