import { ApiProperty, OmitType, PickType } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { CredentialsDto, LoginDto } from './credentials.dto.js';

export class StepUpDto extends OmitType(LoginDto, ['email']) {}

export class ChangeEmailDto extends PickType(CredentialsDto, ['email']) {}

export class TotpCodeDto {
  @ApiProperty({ example: '123456' })
  @Matches(/^\d{6}$/, { message: 'code phải gồm 6 chữ số' })
  code: string;
}

export class TotpSetupDto {
  @ApiProperty({ description: 'Nhập tay vào app nếu không quét được QR' })
  secret: string;

  @ApiProperty({ description: 'Frontend vẽ QR từ chuỗi otpauth:// này' })
  otpauthUrl: string;
}
