import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client.js';

// Mật khẩu của tài khoản mẫu nằm công khai trên GitHub. Chỉ cho chạy với
// database ở máy local, vì trên server có thể quên đặt NODE_ENV.
const { hostname } = new URL(process.env.DATABASE_URL ?? '');
if (!['localhost', '127.0.0.1'].includes(hostname)) {
  throw new Error(`Seed chỉ chạy ở máy local, không chạy với "${hostname}"`);
}

const DEMO_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'demo@example.com',
};

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// Chạy lại nhiều lần vẫn ra cùng kết quả (idempotent).
const demo = { passwordHash: await argon2.hash('demo-password') };
await prisma.user.upsert({
  where: { id: DEMO_USER.id },
  update: demo,
  create: { ...DEMO_USER, ...demo },
});
const admin = {
  passwordHash: await argon2.hash('admin-password'),
  role: 'ADMIN',
} as const;
await prisma.user.upsert({
  where: { email: 'admin@example.com' },
  update: admin,
  create: { email: 'admin@example.com', ...admin },
});
if ((await prisma.alert.count({ where: { userId: DEMO_USER.id } })) === 0) {
  await prisma.alert.createMany({
    data: [
      {
        userId: DEMO_USER.id,
        symbol: 'BTCUSDT',
        threshold: 120000,
        direction: 'ABOVE',
      },
      {
        userId: DEMO_USER.id,
        symbol: 'ETHUSDT',
        threshold: 2500.5,
        direction: 'BELOW',
      },
    ],
  });
}
console.log('Seed xong');
await prisma.$disconnect();
