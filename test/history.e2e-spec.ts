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

  // BÀI TẬP 3: viết hai test sau.
  // a) Tạo user B bằng registerUser, tạo thông báo cho A, rồi gọi API bằng
  //    userB.http. B phải nhận về danh sách rỗng.
  it.todo('user B không thấy thông báo của user A');

  // b) Tạo 45 thông báo (mỗi trang 20). Gọi trang đầu, lấy nextCursor gọi tiếp
  //    bằng /notifications?cursor=..., đến khi nextCursor là null. Gom hết tin
  //    lại: phải đủ 45 tin và không tin nào lặp (dùng new Set để kiểm tra).
  it.todo('đi hết các trang thì đủ 45 tin, không lặp');
});
