export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://price:price@localhost:55432/price_alert_test';

// Dùng database số 1 của Redis, để không đụng dữ liệu đang dùng ở số 0.
export const TEST_REDIS_URL =
  process.env.TEST_REDIS_URL ?? 'redis://localhost:56379/1';
