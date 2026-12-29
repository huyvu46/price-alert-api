import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';

const priceKey = (symbol: string) => `price:${symbol}`;

// Giá mới nhất nằm trong Redis. Hết hạn sau 60 giây: mất kết nối Binance thì
// thà báo "không có giá" còn hơn trả về giá cũ.
@Injectable()
export class PricesService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async set(symbol: string, price: string): Promise<void> {
    await this.redis.set(priceKey(symbol), price, 'EX', 60);
  }

  get(symbol: string): Promise<string | null> {
    return this.redis.get(priceKey(symbol));
  }

  async getMany(
    symbols: string[],
  ): Promise<{ symbol: string; price: string }[]> {
    const prices = await this.redis.mget(symbols.map(priceKey));
    return symbols.flatMap((symbol, i) => {
      const price = prices[i];
      return price === null ? [] : [{ symbol, price }];
    });
  }
}
