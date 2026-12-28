import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';

export const PASSWORD = 'mat-khau-de-test';

// Đăng ký một user mới, trả về client đã gắn sẵn access token.
export async function registerUser(app: INestApplication<App>, email: string) {
  const res = await request(app.getHttpServer())
    .post('/auth/register')
    .send({ email, password: PASSWORD })
    .expect(201);
  const http = request
    .agent(app.getHttpServer())
    .set('Authorization', `Bearer ${res.body.accessToken}`);
  const me = await http.get('/auth/me').expect(200);
  return { id: me.body.id as string, http };
}
