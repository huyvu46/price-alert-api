import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test/test-db.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      JWT_ACCESS_SECRET: 'chi-dung-cho-test-chi-dung-cho-test',
      REDIS_URL: TEST_REDIS_URL,
      RUN_WORKER: 'false', // test nào cần worker thì tự bật
      TOTP_ENCRYPTION_KEY: 'ab'.repeat(32),
    },
    globalSetup: './test/global-setup.ts', // chạy migration trước khi test
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/generated/**', 'src/main.ts', '**/*.spec.ts'],
    },
    fileParallelism: false, // các file test dùng chung một database
  },
});
