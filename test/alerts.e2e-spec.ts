import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/setup-app.js';

const valid = { symbol: 'BTCUSDT', threshold: 120000, direction: 'ABOVE' };
const UNKNOWN_ID = '3f2b8c1e-5d4a-4c6b-9e7f-1a2b3c4d5e6f';

describe('Alerts (e2e)', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const createAlert = async () =>
    (await http().post('/alerts').send(valid).expect(201)).body;

  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterEach(() => app.close());

  describe('Làm sẵn', () => {
    it('tạo rồi đọc lại được', async () => {
      const alert = await createAlert();
      expect(alert).toMatchObject({ ...valid, repeat: false });
      await http().get(`/alerts/${alert.id}`).expect(200, alert);
      await http().get('/alerts').expect(200, [alert]);
    });

    it.each([
      ['ngưỡng âm', { ...valid, threshold: -1 }],
      ['direction sai', { ...valid, direction: 'UP' }],
      ['thiếu symbol', { threshold: 1, direction: 'ABOVE' }],
      ['trường lạ', { ...valid, role: 'admin' }],
    ])('trả 400 khi %s', async (_name, body) => {
      await http().post('/alerts').send(body).expect(400);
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

  describe('Bài tập', () => {
    it('1a. PATCH chỉ sửa trường được gửi', async () => {
      const alert = await createAlert();
      const expected = { ...alert, threshold: 130000 };
      await http()
        .patch(`/alerts/${alert.id}`)
        .send({ threshold: 130000 })
        .expect(200, expected);
      await http().get(`/alerts/${alert.id}`).expect(200, expected);
    });

    it('1b. PATCH id không tồn tại trả 404', async () => {
      await http()
        .patch(`/alerts/${UNKNOWN_ID}`)
        .send({ threshold: 1 })
        .expect(404);
    });

    it('2+3. DELETE trả 204 và cảnh báo biến mất', async () => {
      const alert = await createAlert();
      await http().delete(`/alerts/${alert.id}`).expect(204);
      await http().get(`/alerts/${alert.id}`).expect(404);
    });

    it('2b. DELETE id không tồn tại trả 404', async () => {
      await http().delete(`/alerts/${UNKNOWN_ID}`).expect(404);
    });
  });
});
