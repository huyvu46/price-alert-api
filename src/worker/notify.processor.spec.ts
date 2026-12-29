import { TelegramError } from '../telegram/telegram.client.js';
import { isPermanent } from './notify.processor.js';

describe('isPermanent', () => {
  it('mất mạng không phải lỗi vĩnh viễn', () => {
    expect(isPermanent(new Error('fetch failed'))).toBe(false);
  });

  // BÀI TẬP 1: đổi it.todo thành it.each, mỗi dòng là một mã lỗi.
  // Cần ít nhất: 400, 403 là vĩnh viễn; 429, 500, 502 thì thử lại được.
  // Tạo lỗi bằng: new TelegramError(403, 'mô tả')
  it.todo('phân loại lỗi Telegram theo mã trạng thái');
});
