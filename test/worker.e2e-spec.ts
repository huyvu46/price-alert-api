import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { REDIS } from '../src/redis/redis.module.js';
import { setupApp } from '../src/setup-app.js';
import { AlertMatcherService } from '../src/worker/alert-matcher.service.js';
import { NotifyQueueService } from '../src/worker/notify-queue.service.js';
import { WorkerModule } from '../src/worker/worker.module.js';
import {
  startFakeBinance,
  startFakeTelegram,
  startRedisProxy,
} from './fake-servers.js';
import { registerUser } from './register-user.js';

const CHAT_ID = '12345';

describe('Worker (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let matcher: AlertMatcherService;
  let queue: NotifyQueueService;
  let telegram: Awaited<ReturnType<typeof startFakeTelegram>>;
  let binance: Awaited<ReturnType<typeof startFakeBinance>>;
  let redisProxy: Awaited<ReturnType<typeof startRedisProxy>>;
  let user: Awaited<ReturnType<typeof registerUser>>;

  beforeEach(async () => {
    telegram = await startFakeTelegram();
    binance = await startFakeBinance();
    redisProxy = await startRedisProxy(process.env.REDIS_URL!);
    vi.stubEnv('REDIS_URL', redisProxy.url);
    vi.stubEnv('TELEGRAM_API_URL', telegram.url);
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'token-gia');
    vi.stubEnv('BINANCE_WS_URL', binance.url);
    vi.stubEnv('NOTIFY_BACKOFF_MS', '20');
    vi.stubEnv('SYNC_INTERVAL_MS', '50');

    const mod = await Test.createTestingModule({
      imports: [AppModule, WorkerModule],
    }).compile();
    app = mod.createNestApplication({ logger: false });
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany();
    await app.get<Redis>(REDIS).flushdb();
    setupApp(app);
    await app.init();
    matcher = app.get(AlertMatcherService);
    queue = app.get(NotifyQueueService);

    user = await registerUser(app, 'a@example.com');
    await prisma.user.update({
      where: { id: user.id },
      data: { telegramChatId: CHAT_ID },
    });
  });
  afterEach(async () => {
    await app.close();
    telegram.close();
    binance.close();
    redisProxy.close();
    vi.unstubAllEnvs();
  });

  const createAlert = async (body: object = {}): Promise<string> => {
    const res = await user.http
      .post('/alerts')
      .send({ symbol: 'BTCUSDT', threshold: 100, direction: 'ABOVE', ...body })
      .expect(201);
    return res.body.id;
  };
  const createNotification = (data: object = {}) =>
    prisma.notification.create({
      data: { userId: user.id, message: 'xin chào', ...data },
    });
  // Chờ đến khi thông báo có trạng thái mong đợi.
  const waitStatus = (id: string, status: string) =>
    vi.waitFor(
      async () => {
        const row = await prisma.notification.findUniqueOrThrow({
          where: { id },
        });
        expect(row.status).toBe(status);
        return row;
      },
      { timeout: 4000, interval: 25 },
    );

  describe('So ngưỡng', () => {
    it.each([
      ['ABOVE', '99.99', 0],
      ['ABOVE', '100', 1],
      ['ABOVE', '100.01', 1],
      ['BELOW', '100.01', 0],
      ['BELOW', '100', 1],
      ['BELOW', '99.99', 1],
    ])('%s 100, giá %s: %i cảnh báo', async (direction, price, expected) => {
      await createAlert({ direction });
      expect(await matcher.onPrice('BTCUSDT', price)).toBe(expected);
    });

    it('chỉ xét đúng cặp giá', async () => {
      await createAlert({ symbol: 'ETHUSDT' });
      expect(await matcher.onPrice('BTCUSDT', '200')).toBe(0);
      expect(await matcher.onPrice('ETHUSDT', '200')).toBe(1);
    });

    it('cảnh báo một lần thì báo xong là tắt', async () => {
      const id = await createAlert();
      expect(await matcher.onPrice('BTCUSDT', '101')).toBe(1);
      expect(await matcher.onPrice('BTCUSDT', '102')).toBe(0);
      const res = await user.http.get(`/alerts/${id}`).expect(200);
      expect(res.body.active).toBe(false);
    });

    it('cảnh báo lặp lại chờ giá quay về rồi mới báo tiếp', async () => {
      const id = await createAlert({ repeat: true });
      const letCooldownPass = () =>
        prisma.alert.update({
          where: { id },
          data: { lastTriggeredAt: new Date(Date.now() - 6 * 60_000) },
        });
      expect(await matcher.onPrice('BTCUSDT', '101')).toBe(1);
      await letCooldownPass();
      expect(await matcher.onPrice('BTCUSDT', '102')).toBe(0); // chưa quay về
      expect(await matcher.onPrice('BTCUSDT', '99')).toBe(0); // quay về
      expect(await matcher.onPrice('BTCUSDT', '101')).toBe(1); // vượt lần hai
    });

    it('10 worker cùng nhận một giá thì chỉ tạo một thông báo', async () => {
      await createAlert();
      const counts = await Promise.all(
        Array.from({ length: 10 }, () => matcher.onPrice('BTCUSDT', '101')),
      );
      expect(counts.reduce((a, b) => a + b)).toBe(1);
      expect(await prisma.notification.count()).toBe(1);
    });

    it('cả luồng: giá từ Binance đến tin nhắn Telegram', async () => {
      await createAlert();
      await vi.waitFor(() =>
        expect([...binance.streams]).toEqual(['btcusdt@miniTicker']),
      );
      binance.emitPrice('BTCUSDT', '100.50000000');
      await vi.waitFor(() => expect(telegram.messages).toHaveLength(1), 4000);
      expect(telegram.messages[0]).toEqual({
        chat_id: CHAT_ID,
        text: '🔔 BTCUSDT đã vượt lên trên 100 (giá hiện tại 100.5)',
      });
      await user.http
        .get('/prices/BTCUSDT')
        .expect(200, { symbol: 'BTCUSDT', price: '100.50000000' });
      await vi.waitFor(async () => {
        const res = await user.http.get('/notifications').expect(200);
        expect(res.body.items[0].status).toBe('SENT');
      });
    });
  });

  describe('Không gửi trùng', () => {
    it('job chạy lại cho thông báo đã gửi thì bỏ qua', async () => {
      const sent = await createNotification({ status: 'SENT' });
      const next = await createNotification();
      await queue.enqueue([sent.id]);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await queue.enqueue([next.id]);
      await waitStatus(next.id, 'SENT');
      expect(telegram.messages).toHaveLength(1);
    });
  });

  describe('Thử lại', () => {
    it('user chặn bot (403) thì dừng ngay', async () => {
      telegram.replies.push({ status: 403, description: 'bot was blocked' });
      const { id } = await createNotification();
      await queue.enqueue([id]);
      const row = await waitStatus(id, 'FAILED');
      expect(row.error).toContain('bot was blocked');
      expect(telegram.sendCalls()).toBe(1);
    });

    it('Telegram lỗi 500 hay 429 thì thử lại đến khi được', async () => {
      telegram.replies.push({ status: 500 }, { status: 429 }, { status: 502 });
      const { id } = await createNotification();
      await queue.enqueue([id]);
      await waitStatus(id, 'SENT');
      expect(telegram.sendCalls()).toBe(4);
    });
  });

  describe('Độ bền', () => {
    it('lỗi mãi thì dừng sau 7 lần', async () => {
      telegram.replies.push(...Array(10).fill({ status: 500 }));
      const { id } = await createNotification();
      await queue.enqueue([id]);
      await waitStatus(id, 'FAILED');
      expect(telegram.sendCalls()).toBe(7);
    });

    it('thêm một thông báo vào hàng đợi hai lần chỉ gửi một tin', async () => {
      const { id } = await createNotification();
      await Promise.all([queue.enqueue([id]), queue.enqueue([id])]);
      await waitStatus(id, 'SENT');
      expect(telegram.messages).toHaveLength(1);
    });

    it('thông báo bị sót được đưa lại vào hàng đợi', async () => {
      const { id } = await createNotification({
        createdAt: new Date(Date.now() - 60_000),
      });
      await queue.sweep();
      await waitStatus(id, 'SENT');
    });

    it('mỗi giây gửi tối đa 25 tin, và không mất tin nào', async () => {
      const rows = await Promise.all(
        Array.from({ length: 40 }, () => createNotification()),
      );
      await queue.enqueue(rows.map((row) => row.id));
      await vi.waitFor(() => expect(telegram.messages).toHaveLength(40), 4000);
      // Tin thứ 26 phải cách tin đầu tiên gần một giây.
      expect(telegram.sentAt[25] - telegram.sentAt[0]).toBeGreaterThan(800);
    });

    it('Redis sập thì vẫn xử lý giá, có lại thì gửi bù', async () => {
      await createAlert();
      redisProxy.goDown();
      const start = Date.now();
      expect(await matcher.onPrice('BTCUSDT', '101')).toBe(1);
      expect(Date.now() - start).toBeLessThan(1000); // không đứng chờ Redis

      const { id } = await prisma.notification.findFirstOrThrow();
      await prisma.notification.update({
        where: { id },
        data: { createdAt: new Date(Date.now() - 60_000) },
      });
      redisProxy.goUp();
      await vi.waitFor(() => queue.sweep(), { timeout: 4000, interval: 100 });
      await waitStatus(id, 'SENT');
    });

    it('mất kết nối Binance thì tự nối lại và đăng ký lại', async () => {
      await createAlert();
      await vi.waitFor(() => expect(binance.streams.size).toBe(1));
      binance.dropConnections();
      await vi.waitFor(() => expect(binance.connections()).toBe(2), 4000);
      await vi.waitFor(() => expect(binance.streams.size).toBe(1), 4000);
    });

    it('liên kết Telegram bằng mã dùng một lần', async () => {
      await user.http.delete('/auth/me/telegram').expect(204);
      const { body } = await user.http.post('/auth/me/telegram/link');
      const text = `/start ${new URL(body.url).searchParams.get('start')}`;
      const send = (id: number, update_id: number) =>
        telegram.updates.push({
          update_id,
          message: { text, chat: { id, type: 'private' } },
        });

      send(777, 1);
      await vi.waitFor(() => expect(telegram.messages).toHaveLength(1), 4000);
      send(999, 2); // người khác dùng lại đúng link đó
      await vi.waitFor(() => expect(telegram.messages).toHaveLength(2), 4000);

      const row = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(row.telegramChatId).toBe('777');
    });
  });
});
