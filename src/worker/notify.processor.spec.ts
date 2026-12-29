import { TelegramError } from '../telegram/telegram.client.js';
import { isPermanent } from './notify.processor.js';

describe('isPermanent', () => {
  it('mất mạng không phải lỗi vĩnh viễn', () => {
    expect(isPermanent(new Error('fetch failed'))).toBe(false);
  });

  it.each([
    [400, true], // gửi sai dữ liệu
    [403, true], // user chặn bot
    [429, false], // gửi quá nhanh
    [500, false], // Telegram lỗi
    [502, false],
  ])('mã %i → vĩnh viễn: %s', (status, expected) => {
    expect(isPermanent(new TelegramError(status, 'lỗi'))).toBe(expected);
  });
});
