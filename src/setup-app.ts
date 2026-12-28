import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { INestApplication, ValidationPipe } from '@nestjs/common';

// Tách riêng để main.ts và test dùng chung một cấu hình.
export function setupApp(app: INestApplication): void {
  app.use(
    // Thêm các header bảo mật: CSP, nosniff, chống nhúng iframe, HSTS...
    helmet({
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
