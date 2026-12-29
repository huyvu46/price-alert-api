import type { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';

// Dùng cho lỗi ở phần chạy nền: không có request nào để trả về 500, nên nếu
// không báo thì sẽ không ai biết.
export function reportError(logger: Logger, error: unknown): void {
  logger.error(error);
  Sentry.captureException(error);
}
