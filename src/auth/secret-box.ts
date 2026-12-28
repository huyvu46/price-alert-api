import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Mã hoá AES-256-GCM. Khác với mật khẩu, secret TOTP phải đọc lại được để tính
// mã 6 số, nên không băm được mà phải mã hoá. Khoá nằm ngoài database.
function key(): Buffer {
  const hex = process.env.TOTP_ENCRYPTION_KEY ?? '';
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new Error('TOTP_ENCRYPTION_KEY phải là 64 ký tự hex (32 byte)');
  }
  return Buffer.from(hex, 'hex');
}

// context (ở đây là userId) được xác thực kèm: chép bản mã của user này sang
// user khác thì giải mã sẽ báo lỗi.
export function encrypt(plain: string, context: string): string {
  const iv = randomBytes(12); // mỗi lần mã hoá một IV mới
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((part) => part.toString('base64url'))
    .join('.');
}

export function decrypt(box: string, context: string): string {
  const [iv, tag, data] = box
    .split('.')
    .map((part) => Buffer.from(part, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', key(), iv, {
    authTagLength: 16,
  });
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString(
    'utf8',
  );
}

// Gọi lúc khởi động, để thiếu khoá thì biết ngay.
export function assertEncryptionKey(): void {
  key();
}
