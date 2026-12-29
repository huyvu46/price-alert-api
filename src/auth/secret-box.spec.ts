import { decrypt, encrypt } from './secret-box.js';

describe('secret-box', () => {
  beforeEach(() => vi.stubEnv('TOTP_ENCRYPTION_KEY', 'ab'.repeat(32)));
  afterEach(() => vi.unstubAllEnvs());

  it('mã hoá rồi giải mã ra đúng bản gốc', () => {
    expect(decrypt(encrypt('bí mật', 'user-1'), 'user-1')).toBe('bí mật');
  });

  it('mã hoá hai lần ra hai kết quả khác nhau', () => {
    expect(encrypt('x', 'user-1')).not.toBe(encrypt('x', 'user-1'));
  });

  it('bản mã của user này không giải được bằng user khác', () => {
    const box = encrypt('x', 'user-1');
    expect(() => decrypt(box, 'user-2')).toThrow();
  });

  it('bản mã bị sửa thì báo lỗi, không trả về dữ liệu sai', () => {
    const [iv, tag, data] = encrypt('0000', 'user-1').split('.');
    const tampered = Buffer.from(data, 'base64url');
    tampered[0] ^= 1; // lật một bit
    const box = [iv, tag, tampered.toString('base64url')].join('.');
    expect(() => decrypt(box, 'user-1')).toThrow();
  });

  it('khoá sai định dạng thì báo lỗi rõ ràng', () => {
    vi.stubEnv('TOTP_ENCRYPTION_KEY', 'ngan-qua');
    expect(() => encrypt('x', 'user-1')).toThrow('TOTP_ENCRYPTION_KEY');
  });
});
