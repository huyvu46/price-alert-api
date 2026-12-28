import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { DEMO_USER } from '../src/demo-user.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Seed tạo tài khoản mẫu, không chạy trên production');
}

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
