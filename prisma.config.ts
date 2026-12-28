import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // Để trống được, vì "prisma generate" không cần kết nối database.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
