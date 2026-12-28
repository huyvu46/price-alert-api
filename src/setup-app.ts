import cookieParser from 'cookie-parser';
import { INestApplication, ValidationPipe } from '@nestjs/common';

// Tách riêng để main.ts và test dùng chung một cấu hình.
export function setupApp(app: INestApplication): void {
  app.use(cookieParser()); // đọc refresh token từ cookie
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // bỏ các trường không khai báo trong DTO
      forbidNonWhitelisted: true, // có trường lạ thì trả 400 (chống mass assignment)
      transform: true, // biến JSON thuần thành instance của DTO
    }),
  );
}
