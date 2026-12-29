import 'dotenv/config';
import * as Sentry from '@sentry/nestjs';

// Phải là import đầu tiên trong main.ts. Không có SENTRY_DSN thì Sentry tắt, và
// mọi lệnh gọi Sentry trong code không làm gì cả.
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV,
    release: process.env.RELEASE,
    // Lỗi gửi ra bên thứ ba, nên không kèm cookie, header hay nội dung request.
    beforeSend(event) {
      delete event.request;
      delete event.user;
      return event;
    },
  });
}
