import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { DEMO_USER } from '../src/demo-user.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// Chạy lại nhiều lần vẫn ra cùng kết quả (idempotent).
await prisma.user.upsert({
  where: { id: DEMO_USER.id },
  update: {},
  create: DEMO_USER,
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
