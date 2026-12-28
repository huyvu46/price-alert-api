import { PartialType } from '@nestjs/swagger';
import { CreateAlertDto } from './create-alert.dto.js';

// Giữ nguyên các luật validate của CreateAlertDto, nhưng trường nào cũng tuỳ chọn.
export class UpdateAlertDto extends PartialType(CreateAlertDto, {
  skipNullProperties: false, // gửi null vẫn bị validate, không lọt vào dữ liệu
}) {}
