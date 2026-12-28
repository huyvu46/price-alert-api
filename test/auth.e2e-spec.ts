import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup-app.js';
import { PASSWORD, registerUser } from './register-user.js';

const EMAIL = 'a@example.com';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const login = (email = EMAIL, password = PASSWORD) =>
    http().post('/auth/login').send({ email, password });
  // Lấy phần "refresh_token=..." trong header Set-Cookie.
  const cookieOf = (res: request.Response) =>
    res.get('Set-Cookie')![0].split(';')[0];
  const refresh = (cookie: string) =>
    http().post('/auth/refresh').set('Cookie', cookie);

  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany();
    await registerUser(app, EMAIL);
  });
  afterEach(() => app.close());

  describe('Đăng ký và đăng nhập', () => {
    it('lưu mật khẩu dạng argon2, không lưu bản gốc', async () => {
      const user = await prisma.user.findUniqueOrThrow({
        where: { email: EMAIL },
      });
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    });

    it('email trùng trả 409, kể cả khi viết hoa', async () => {
      await http()
        .post('/auth/register')
        .send({ email: 'A@Example.com', password: PASSWORD })
        .expect(409);
    });

    it('không tự phong admin lúc đăng ký được', async () => {
      await http()
        .post('/auth/register')
        .send({ email: 'x@example.com', password: PASSWORD, role: 'ADMIN' })
        .expect(400);
    });

    it('sai mật khẩu và sai email trả về cùng một lỗi', async () => {
      const wrongPassword = await login(EMAIL, 'sai-mat-khau').expect(401);
      const wrongEmail = await login('khong-co@example.com').expect(401);
      expect(wrongPassword.body).toEqual(wrongEmail.body);
    });

    it('refresh token nằm trong cookie HttpOnly, SameSite=Strict', async () => {
      const res = await login().expect(200);
      const cookie = res.get('Set-Cookie')![0];
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Strict');
      expect(Object.keys(res.body)).toEqual(['accessToken']);
    });
  });

  describe('Access token', () => {
    const me = (token: string) =>
      http().get('/auth/me').set('Authorization', `Bearer ${token}`);

    it('từ chối token giả, token hết hạn và token alg=none', async () => {
      const jwt = app.get(JwtService, { strict: false });
      const payload = { sub: 'x', role: 'ADMIN' };
      const b64 = (v: object) =>
        Buffer.from(JSON.stringify(v)).toString('base64url');

      await me(
        await jwt.signAsync(payload, {
          secret: 'khoa-cua-ke-tan-cong-khoa-cua-ke-tan-cong',
        }),
      ).expect(401);
      await me(await jwt.signAsync(payload, { expiresIn: -10 })).expect(401);
      await me(`${b64({ alg: 'none', typ: 'JWT' })}.${b64(payload)}.`).expect(
        401,
      );
    });
  });

  describe('Refresh token', () => {
    it('refresh trả token mới, token cũ không dùng lại được', async () => {
      const first = cookieOf(await login());
      const second = cookieOf(await refresh(first).expect(200));
      expect(second).not.toBe(first);
      await refresh(first).expect(401);
    });

    it('logout xong thì refresh token hết tác dụng', async () => {
      const cookie = cookieOf(await login());
      await http().post('/auth/logout').set('Cookie', cookie).expect(204);
      await refresh(cookie).expect(401);
    });

    it('dùng lại token cũ thì cả family bị thu hồi', async () => {
      const stolen = cookieOf(await login());
      const latest = cookieOf(await refresh(stolen).expect(200));
      const otherDevice = cookieOf(await login());

      await refresh(stolen).expect(401); // phát hiện dùng lại
      await refresh(latest).expect(401); // token mới nhất cũng mất hiệu lực
      await refresh(otherDevice).expect(200); // thiết bị khác không ảnh hưởng
    });
  });

  describe('Vai trò admin', () => {
    it('user thường gọi API admin trả 403', async () => {
      const { body } = await login();
      await http()
        .get('/admin/users')
        .set('Authorization', `Bearer ${body.accessToken}`)
        .expect(403);
    });

    it('admin xem được danh sách, không lộ passwordHash', async () => {
      await prisma.user.update({
        where: { email: EMAIL },
        data: { role: 'ADMIN' },
      });
      const { body } = await login();
      const res = await http()
        .get('/admin/users')
        .set('Authorization', `Bearer ${body.accessToken}`)
        .expect(200);
      expect(res.body).toEqual([
        {
          id: expect.any(String),
          email: EMAIL,
          role: 'ADMIN',
          totpEnabled: false,
          alertCount: 0,
        },
      ]);
    });
  });
});
