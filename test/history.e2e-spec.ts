import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup-app.js';
import { registerUser } from './register-user.js';

describe('Lịch sử thông báo (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let userA: Awaited<ReturnType<typeof registerUser>>;

  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany();
    userA = await registerUser(app, 'a@example.com');
  });
  afterEach(() => app.close());

  // Tạo sẵn thông báo "tin 1", "tin 2"... tin sau mới hơn tin trước.
  const seed = (userId: string, count: number) =>
    prisma.notification.createMany({
      data: Array.from({ length: count }, (_, i) => ({
        userId,
        message: `tin ${i + 1}`,
        createdAt: new Date(Date.now() + i * 1000),
      })),
    });

  it('tin mới nhất đứng đầu', async () => {
    await seed(userA.id, 3);
    const { body } = await userA.http.get('/notifications').expect(200);
    expect(body.items.map((n: { message: string }) => n.message)).toEqual([
      'tin 3',
      'tin 2',
      'tin 1',
    ]);
    expect(body.nextCursor).toBeNull();
  });

  it('user B không thấy thông báo của user A', async () => {
    const userB = await registerUser(app, 'b@example.com');
    await seed(userA.id, 2);
    const { body } = await userB.http.get('/notifications').expect(200);
    expect(body.items).toEqual([]);
  });

  it('đi hết các trang thì đủ 45 tin, không lặp', async () => {
    await seed(userA.id, 45);
    const ids: string[] = [];
    let url = '/notifications';
    while (url) {
      const { body } = await userA.http.get(url).expect(200);
      ids.push(...body.items.map((i: { id: string }) => i.id));
      url = body.nextCursor ? `/notifications?cursor=${body.nextCursor}` : '';
    }
    expect(ids).toHaveLength(45);
    expect(new Set(ids).size).toBe(45);
  });
});
