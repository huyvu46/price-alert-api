import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Secret, TOTP } from 'otpauth';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup-app.js';
import { PASSWORD, registerUser } from './register-user.js';

const EMAIL = 'a@example.com';
const MINUTE = 60_000;

describe('Account và 2FA (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let user: Awaited<ReturnType<typeof registerUser>>;

  const http = () => request(app.getHttpServer());
  const login = (body: object = {}) =>
    http()
      .post('/auth/login')
      .send({ email: EMAIL, password: PASSWORD, ...body });
  // Chỉnh đồng hồ của server, để không phải chờ thật.
  const skip = (ms: number) => vi.setSystemTime(Date.now() + ms);

  // Trả về client có access token vừa step-up.
  const stepUp = async (body: object = {}) => {
    const res = await user.http
      .post('/auth/step-up')
      .send({ password: PASSWORD, ...body })
      .expect(200);
    return request
      .agent(app.getHttpServer())
      .set('Authorization', `Bearer ${res.body.accessToken}`);
  };

  // Bật 2FA, trả về hàm sinh mã 6 số giống app trên điện thoại.
  const enable2fa = async () => {
    const client = await stepUp();
    const setup = await client.post('/auth/me/2fa/setup').expect(200);
    const totp = new TOTP({ secret: Secret.fromBase32(setup.body.secret) });
    const code = () => totp.generate();
    await client.post('/auth/me/2fa/enable').send({ code: code() }).expect(204);
    skip(30_000); // sang chu kỳ mới, có mã mới
    return code;
  };

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany();
    await prisma.loginAttempt.deleteMany();
    user = await registerUser(app, EMAIL);
  });
  afterEach(async () => {
    vi.useRealTimers();
    await app.close();
  });

  describe('Step-up', () => {
    it('chưa nhập lại mật khẩu thì không xoá được tài khoản', async () => {
      const res = await user.http.delete('/auth/me').expect(403);
      expect(res.body.code).toBe('STEP_UP_REQUIRED');
    });

    it('nhập lại mật khẩu rồi thì xoá được, dữ liệu mất theo', async () => {
      await user.http
        .post('/alerts')
        .send({ symbol: 'BTCUSDT', threshold: 1, direction: 'ABOVE' })
        .expect(201);
      await (await stepUp()).delete('/auth/me').expect(204);
      expect(await prisma.alert.count()).toBe(0);
      await user.http.get('/auth/me').expect(401);
    });

    it('step-up hết hạn sau 5 phút', async () => {
      const client = await stepUp();
      skip(4 * MINUTE);
      await client
        .patch('/auth/me/email')
        .send({ email: 'moi@example.com' })
        .expect(204);
      skip(2 * MINUTE);
      await client.delete('/auth/me').expect(403);
    });
  });

  describe('Khoá tạm', () => {
    const wrong = () => login({ password: 'sai-mat-khau' });

    it('sai 5 lần thì lần thứ 6 bị chặn, dù mật khẩu đúng', async () => {
      for (let i = 0; i < 5; i++) await wrong().expect(401);
      await login().expect(429);
      skip(16 * MINUTE);
      await login().expect(200);
    });

    it('email chưa đăng ký cũng bị khoá y như vậy', async () => {
      const email = 'khong-co@example.com';
      for (let i = 0; i < 5; i++) await login({ email }).expect(401);
      await login({ email }).expect(429);
    });

    it('gửi 8 request cùng lúc cũng chỉ được thử 5 lần', async () => {
      const results = await Promise.all(Array.from({ length: 8 }, wrong));
      expect(results.filter((r) => r.status === 401)).toHaveLength(5);
      expect(results.filter((r) => r.status === 429)).toHaveLength(3);
    });

    it('đăng nhập đúng thì đếm lại từ đầu', async () => {
      for (let i = 0; i < 4; i++) await wrong().expect(401);
      await login().expect(200);
      await wrong().expect(401);
      await login().expect(200);
    });
  });

  describe('2FA', () => {
    it('bật 2FA rồi thì đăng nhập phải có mã', async () => {
      const code = await enable2fa();
      const res = await login().expect(401);
      expect(res.body.code).toBe('TOTP_REQUIRED');
      await login({ code: code() }).expect(200);
    });

    it('secret trong database đã được mã hoá', async () => {
      const client = await stepUp();
      const { body } = await client.post('/auth/me/2fa/setup').expect(200);
      const row = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(row.totpSecret).not.toContain(body.secret);
      expect(row.totpEnabledAt).toBeNull();
    });

    it('một mã không dùng được hai lần', async () => {
      const code = await enable2fa();
      await login({ code: code() }).expect(200);
      await login({ code: code() }).expect(401);
      skip(30_000);
      await login({ code: code() }).expect(200);
    });

    it('bật 2FA rồi thì step-up cũng phải có mã', async () => {
      const code = await enable2fa();
      await user.http
        .post('/auth/step-up')
        .send({ password: PASSWORD })
        .expect(401);
      const client = await stepUp({ code: code() });
      await client.post('/auth/me/2fa/disable').expect(204);
      await login().expect(200);
    });
  });

  describe('Hạ tầng', () => {
    it('quá 10 lần đăng nhập mỗi phút từ một IP thì trả 429', async () => {
      for (let i = 0; i < 10; i++) {
        await login({ email: `u${i}@example.com` }).expect(401);
      }
      await login({ email: 'u11@example.com' }).expect(429);
    });

    it('có header bảo mật, và CORS chỉ cho phép frontend của mình', async () => {
      const res = await http()
        .get('/auth/me')
        .set('Origin', 'https://evil.com')
        .expect(401);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['content-security-policy']).toBeDefined();
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
    });
  });
});
