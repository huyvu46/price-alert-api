import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { PricesService } from './prices.service.js';

export class PriceDto {
  @ApiProperty({ example: 'BTCUSDT' })
  symbol: string;

  @ApiProperty({ example: '120000.10', description: 'Chuỗi, để không lệch số' })
  price: string;
}

export class PricesQueryDto {
  @ApiProperty({ example: 'BTCUSDT,ETHUSDT', description: 'Tối đa 50 cặp' })
  @Matches(/^[A-Z0-9]{5,20}(,[A-Z0-9]{5,20}){0,49}$/, {
    message: 'symbols là các cặp giá viết hoa, cách nhau bằng dấu phẩy',
  })
  symbols: string;
}

@ApiBearerAuth()
@ApiTags('prices')
@Controller('prices')
export class PricesController {
  constructor(private readonly prices: PricesService) {}

  // Lấy nhiều cặp trong một request. Cặp chưa có giá thì không nằm trong kết quả.
  @Get()
  findMany(@Query() { symbols }: PricesQueryDto): Promise<PriceDto[]> {
    return this.prices.getMany([...new Set(symbols.split(','))]);
  }

  @Get(':symbol')
  async findOne(@Param('symbol') symbol: string): Promise<PriceDto> {
    const price = await this.prices.get(symbol);
    if (price === null) throw new NotFoundException('Chưa có giá');
    return { symbol, price };
  }
}
