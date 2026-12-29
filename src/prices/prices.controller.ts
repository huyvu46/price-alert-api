import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { PricesService } from './prices.service.js';

export class PriceDto {
  @ApiProperty({ example: 'BTCUSDT' })
  symbol: string;

  @ApiProperty({ example: '120000.10', description: 'Chuỗi, để không lệch số' })
  price: string;
}

@ApiBearerAuth()
@ApiTags('prices')
@Controller('prices')
export class PricesController {
  constructor(private readonly prices: PricesService) {}

  @Get(':symbol')
  async findOne(@Param('symbol') symbol: string): Promise<PriceDto> {
    const price = await this.prices.get(symbol);
    if (price === null) throw new NotFoundException('Chưa có giá');
    return { symbol, price };
  }
}
