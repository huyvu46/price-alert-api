import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

// Tách riêng để main.ts và test dùng chung một cấu hình.
export function setupApp(app: INestApplication): void {
  // Đứng sau nginx thì IP thật nằm trong header X-Forwarded-For. Không đặt thì
  // mọi user bị tính chung một IP khi giới hạn tốc độ. Chỉ bật khi có proxy, vì
  // nếu không ai cũng tự giả header này được.
  if (process.env.TRUST_PROXY) {
    (app as NestExpressApplication).set(
      'trust proxy',
      Number(process.env.TRUST_PROXY),
    );
  }
  app.use(
    // Thêm các header bảo mật: CSP, nosniff, chống nhúng iframe...
    helmet({
      // HTTPS do Caddy lo, nên HSTS cũng đặt ở đó để không bị lặp.
      strictTransportSecurity: false,
      contentSecurityPolicy: {
        // Ở máy local không có HTTPS, nên không ép đổi http thành https.
        directives:
          process.env.NODE_ENV === 'production'
            ? {}
            : { upgradeInsecureRequests: null },
      },
    }),
  );
  // Chỉ frontend của mình được đọc kết quả API kèm cookie.
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
    credentials: true,
  });
  app.use(cookieParser()); // đọc refresh token từ cookie
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // bỏ các trường không khai báo trong DTO
      forbidNonWhitelisted: true, // có trường lạ thì trả 400 (chống mass assignment)
      transform: true, // biến JSON thuần thành instance của DTO
    }),
  );
}
