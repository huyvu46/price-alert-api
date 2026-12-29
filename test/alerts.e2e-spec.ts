import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup-app.js';
import { registerUser } from './register-user.js';

const valid = { symbol: 'BTCUSDT', threshold: 120000, direction: 'ABOVE' };
const UNKNOWN_ID = '3f2b8c1e-5d4a-4c6b-9e7f-1a2b3c4d5e6f';

describe('Alerts (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let userA: Awaited<ReturnType<typeof registerUser>>;
  const http = () => userA.http;
  const createAlert = async () =>
    (await http().post('/alerts').send(valid).expect(201)).body;

  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany(); // cascade xoá luôn alerts
    userA = await registerUser(app, 'a@example.com');
  });
  afterEach(() => app.close());

  describe('Tạo và đọc', () => {
    it('tạo rồi đọc lại được', async () => {
      const alert = await createAlert();
      expect(alert).toMatchObject({ ...valid, repeat: false });
      await http().get(`/alerts/${alert.id}`).expect(200, alert);
      await http().get('/alerts').expect(200, [alert]);
    });

    it.each([
      ['ngưỡng âm', { ...valid, threshold: -1 }],
      ['direction sai', { ...valid, direction: 'UP' }],
      ['ngưỡng quá lớn', { ...valid, threshold: 1e13 }],
      ['thiếu symbol', { threshold: 1, direction: 'ABOVE' }],
      ['trường lạ', { ...valid, role: 'admin' }],
    ])('trả 400 khi %s', async (_name, body) => {
      await http().post('/alerts').send(body).expect(400);
    });

    it('dữ liệu nằm trong database, không mất khi server khởi động lại', async () => {
      const alert = await createAlert();
      const row = await prisma.alert.findUniqueOrThrow({
        where: { id: alert.id },
      });
      expect(row.userId).toBe(userA.id);
      expect(row.threshold.toString()).toBe('120000');
    });

    it('PATCH trả 400 khi gửi null', async () => {
      const alert = await createAlert();
      await http()
        .patch(`/alerts/${alert.id}`)
        .send({ threshold: null })
        .expect(400);
    });

    it('trả 404 khi không có id, 400 khi id không phải UUID', async () => {
      await http().get(`/alerts/${UNKNOWN_ID}`).expect(404);
      await http().get('/alerts/abc').expect(400);
    });
  });

  describe('Sửa và xoá', () => {
    it('PATCH chỉ sửa trường được gửi', async () => {
      const alert = await createAlert();
      const expected = { ...alert, threshold: 130000 };
      await http()
        .patch(`/alerts/${alert.id}`)
        .send({ threshold: 130000 })
        .expect(200, expected);
      await http().get(`/alerts/${alert.id}`).expect(200, expected);
    });

    it('PATCH id không tồn tại trả 404', async () => {
      await http()
        .patch(`/alerts/${UNKNOWN_ID}`)
        .send({ threshold: 1 })
        .expect(404);
    });

    it('DELETE trả 204 và cảnh báo biến mất', async () => {
      const alert = await createAlert();
      await http().delete(`/alerts/${alert.id}`).expect(204);
      await http().get(`/alerts/${alert.id}`).expect(404);
    });

    it('DELETE id không tồn tại trả 404', async () => {
      await http().delete(`/alerts/${UNKNOWN_ID}`).expect(404);
    });
  });

  describe('Giới hạn 50 cảnh báo mỗi tài khoản', () => {
    const seed = (userId: string, count: number) =>
      prisma.alert.createMany({
        data: Array.from({ length: count }, () => ({
          userId,
          symbol: 'BTCUSDT',
          threshold: 120000,
          direction: 'ABOVE' as const,
        })),
      });

    it('cái thứ 50 tạo được, cái thứ 51 trả 409', async () => {
      await seed(userA.id, 49);
      await http().post('/alerts').send(valid).expect(201);
      await http().post('/alerts').send(valid).expect(409);
    });

    it('xoá bớt thì tạo được tiếp', async () => {
      await seed(userA.id, 49);
      const alert = await createAlert();
      await http().delete(`/alerts/${alert.id}`).expect(204);
      await http().post('/alerts').send(valid).expect(201);
    });

    it('người khác đã đầy không ảnh hưởng đến mình', async () => {
      const userB = await registerUser(app, 'b@example.com');
      await seed(userB.id, 50);
      await http().post('/alerts').send(valid).expect(201);
    });

    // Lỗi tranh chấp lúc có lúc không, nên phải thử nhiều lượt mới bắt được.
    it('gửi 10 request cùng lúc cũng không vượt quá 50', async () => {
      for (let round = 0; round < 6; round++) {
        await prisma.alert.deleteMany();
        await seed(userA.id, 49);
        const results = await Promise.all(
          Array.from({ length: 10 }, () => http().post('/alerts').send(valid)),
        );
        const statuses = results.map((r) => r.status).sort();
        expect(statuses).toEqual([201, ...Array(9).fill(409)]);
      }
    });
  });

  describe('Phân quyền', () => {
    it('chưa đăng nhập thì trả 401', async () => {
      await request(app.getHttpServer()).get('/alerts').expect(401);
    });

    it('user B không xem, sửa, xoá được cảnh báo của user A', async () => {
      const alert = await createAlert();
      const userB = await registerUser(app, 'b@example.com');

      await userB.http.get('/alerts').expect(200, []);
      await userB.http.get(`/alerts/${alert.id}`).expect(404);
      await userB.http
        .patch(`/alerts/${alert.id}`)
        .send({ threshold: 1 })
        .expect(404);
      await userB.http.delete(`/alerts/${alert.id}`).expect(404);

      // Cảnh báo của A vẫn nguyên vẹn.
      await http().get(`/alerts/${alert.id}`).expect(200, alert);
    });
  });
});
