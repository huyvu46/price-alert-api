import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PricesService } from '../src/prices/prices.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup-app.js';
import { registerUser } from './register-user.js';

describe('Hạ tầng (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    vi.stubEnv('TRUST_PROXY', '1');
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    setupApp(app);
    await app.init();
    await app.get(PrismaService).user.deleteMany();
    await app.get(PrismaService).loginAttempt.deleteMany();
  });
  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  it('health không cần đăng nhập', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok' });
  });

  it('ready báo tên phần bị hỏng, không lộ chi tiết lỗi', async () => {
    const http = request(app.getHttpServer());
    await http.get('/health/ready').expect(200, { status: 'ok' });

    vi.spyOn(app.get(PrismaService), '$queryRaw').mockRejectedValue(
      new Error('mật khẩu database là price'),
    );
    await http
      .get('/health/ready')
      .expect(503, { status: 'error', down: ['database'] });
  });

  it('mỗi request có mã riêng, bỏ qua mã không hợp lệ', async () => {
    const get = (id: string) =>
      request(app.getHttpServer()).get('/health').set('X-Request-Id', id);
    const ok = await get('0123456789abcdef');
    expect(ok.headers['x-request-id']).toBe('0123456789abcdef');
    const bad = await get('{"level":"error"}');
    expect(bad.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('lấy giá nhiều cặp, bỏ qua cặp chưa có giá', async () => {
    const { http } = await registerUser(app, 'a@example.com');
    const prices = app.get(PricesService);
    await prices.set('BTCUSDT', '120000.10');
    await prices.set('ETHUSDT', '4000');
    await http.get('/prices?symbols=BTCUSDT,XXXUSDT,ETHUSDT').expect(200, [
      { symbol: 'BTCUSDT', price: '120000.10' },
      { symbol: 'ETHUSDT', price: '4000' },
    ]);
    await http.get('/prices?symbols=btc').expect(400);
  });

  it('đứng sau proxy thì mỗi IP có giới hạn đăng nhập riêng', async () => {
    const login = (ip: string, i: number) =>
      request(app.getHttpServer())
        .post('/auth/login')
        .set('X-Forwarded-For', ip)
        .send({ email: `u${i}@example.com`, password: 'sai-mat-khau' });
    for (let i = 0; i < 10; i++) await login('1.1.1.1', i).expect(401);
    await login('1.1.1.1', 11).expect(429);
    await login('2.2.2.2', 12).expect(401);
  });
});
