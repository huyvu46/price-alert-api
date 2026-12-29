import { randomUUID } from 'node:crypto';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Notification', () => {
  const prisma = new PrismaService();
  let userId: string;
  let alertId: string;

  beforeEach(async () => {
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@example.com`,
        passwordHash: 'x',
        alerts: {
          create: { symbol: 'BTCUSDT', threshold: 1, direction: 'ABOVE' },
        },
      },
      include: { alerts: true },
    });
    userId = user.id;
    alertId = user.alerts[0].id;
  });
  afterAll(() => prisma.$disconnect());

  const notify = () =>
    prisma.notification.create({
      data: { userId, alertId, message: 'BTC vượt 120000' },
    });

  it('lưu được thông báo, createdAt tự điền', async () => {
    expect((await notify()).createdAt).toBeInstanceOf(Date);
  });

  it('xoá cảnh báo thì lịch sử vẫn còn, alertId thành null', async () => {
    const { id } = await notify();
    await prisma.alert.delete({ where: { id: alertId } });
    const row = await prisma.notification.findUnique({ where: { id } });
    expect(row).toMatchObject({ alertId: null, message: 'BTC vượt 120000' });
  });

  it('xoá user thì xoá luôn thông báo', async () => {
    const { id } = await notify();
    await prisma.user.delete({ where: { id: userId } });
    expect(await prisma.notification.findUnique({ where: { id } })).toBeNull();
  });
});
