import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { WebSocket } from 'ws';
import { PricesService } from '../prices/prices.service.js';
import { reportError } from '../logging/report-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AlertMatcherService } from './alert-matcher.service.js';

const SYNC_INTERVAL_MS = 5_000;
const SILENCE_LIMIT_MS = 60_000;
const OUTAGE_LIMIT_MS = 5 * 60_000;
const MAX_STREAMS = 1024; // giới hạn của Binance cho một kết nối

const stream = (symbol: string) => `${symbol.toLowerCase()}@miniTicker`;

// Giữ một kết nối WebSocket tới Binance và chuyển giá mới cho matcher.
@Injectable()
export class PriceIngestService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(PriceIngestService.name);
  private ws?: WebSocket;
  private stopped = false;
  private failures = 0;
  private lastSeen = Date.now();
  private outageReported = false;
  private requestId = 0;
  private timer?: NodeJS.Timeout;
  private reconnectTimer?: NodeJS.Timeout;
  private readonly subscribed = new Set<string>();
  private readonly latest = new Map<string, string>();
  private readonly busy = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
    private readonly matcher: AlertMatcherService,
  ) {}

  onApplicationBootstrap(): void {
    this.connect();
    const interval = Number(process.env.SYNC_INTERVAL_MS ?? SYNC_INTERVAL_MS);
    this.timer = setInterval(() => this.tick(), interval);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    clearInterval(this.timer);
    clearTimeout(this.reconnectTimer);
    this.ws?.terminate();
  }

  private connect(): void {
    const base =
      process.env.BINANCE_WS_URL ?? 'wss://data-stream.binance.vision';
    const ws = new WebSocket(`${base}/ws`, { handshakeTimeout: 10_000 });
    this.ws = ws;

    ws.on('open', () => {
      this.logger.log('Đã kết nối Binance');
      this.lastSeen = Date.now();
      this.subscribed.clear(); // kết nối mới thì phải đăng ký lại từ đầu
      this.tick();
    });
    // Binance gửi ping đều đặn, thư viện ws tự trả lời pong.
    ws.on('ping', () => (this.lastSeen = Date.now()));
    ws.on('message', (data) => this.onMessage(String(data)));
    ws.on('error', (error) => this.logger.warn(`Binance: ${error.message}`));
    ws.on('close', () => this.scheduleReconnect());
  }

  // Chờ lâu dần (1s, 2s, 4s... tối đa 30s), cộng thêm phần ngẫu nhiên để nhiều
  // server không cùng kết nối lại một lúc.
  private scheduleReconnect(): void {
    if (this.stopped) return;
    const max = Math.min(30_000, 1000 * 2 ** this.failures++);
    const delay = max / 2 + Math.random() * (max / 2);
    this.logger.warn(`Mất kết nối Binance, thử lại sau ${Math.round(delay)}ms`);
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
  }

  private tick(): void {
    this.checkOutage();
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    // Kết nối "chết lâm sàng": vẫn mở nhưng không còn dữ liệu.
    if (Date.now() - this.lastSeen > SILENCE_LIMIT_MS) {
      this.ws.terminate(); // sự kiện close sẽ lo phần kết nối lại
      return;
    }
    this.syncSymbols(this.ws).catch((e: unknown) =>
      reportError(this.logger, e),
    );
  }

  // Mất vài giây là chuyện thường, tự nối lại được. Quá 5 phút thì không ai nhận
  // được cảnh báo nào, phải báo cho người quản trị, và chỉ báo một lần.
  private checkOutage(): void {
    const down = Date.now() - this.lastSeen > OUTAGE_LIMIT_MS;
    if (down && !this.outageReported) {
      reportError(this.logger, new Error('Mất dữ liệu Binance quá 5 phút'));
    }
    this.outageReported = down;
  }

  // Chỉ đăng ký những cặp giá đang có cảnh báo hoạt động.
  private async syncSymbols(ws: WebSocket): Promise<void> {
    const rows = await this.prisma.alert.findMany({
      where: { active: true },
      distinct: ['symbol'],
      select: { symbol: true },
      take: MAX_STREAMS,
    });
    if (ws.readyState !== WebSocket.OPEN || ws !== this.ws) return;

    const wanted = new Set(rows.map((row) => row.symbol));
    const added = [...wanted].filter((s) => !this.subscribed.has(s));
    const removed = [...this.subscribed].filter((s) => !wanted.has(s));
    this.request(ws, 'SUBSCRIBE', added);
    this.request(ws, 'UNSUBSCRIBE', removed);
    added.forEach((s) => this.subscribed.add(s));
    removed.forEach((s) => this.subscribed.delete(s));
  }

  private request(ws: WebSocket, method: string, symbols: string[]): void {
    if (symbols.length === 0) return;
    this.logger.log(`${method} ${symbols.join(', ')}`);
    const params = symbols.map(stream);
    ws.send(JSON.stringify({ method, params, id: ++this.requestId }));
  }

  private onMessage(raw: string): void {
    this.lastSeen = Date.now();
    let event: { e?: string; s?: string; c?: string };
    try {
      event = JSON.parse(raw) as typeof event;
    } catch {
      return;
    }
    // s là cặp giá, c là giá mới nhất.
    if (event.e !== '24hrMiniTicker' || !event.s || !event.c) return;
    this.failures = 0;
    this.latest.set(event.s, event.c);
    void this.drain(event.s);
  }

  // Mỗi cặp giá chỉ xử lý một giá tại một thời điểm. Database chậm thì bỏ qua
  // giá cũ, lấy luôn giá mới nhất, không để dồn ứ.
  private async drain(symbol: string): Promise<void> {
    if (this.busy.has(symbol)) return;
    this.busy.add(symbol);
    try {
      let price: string | undefined;
      while ((price = this.latest.get(symbol)) !== undefined) {
        this.latest.delete(symbol);
        await Promise.all([
          // Redis lỗi thì chỉ mất giá để hiển thị, vẫn phải so ngưỡng.
          this.prices
            .set(symbol, price)
            .catch((e: Error) => this.logger.warn(`Redis: ${e.message}`)),
          this.matcher.onPrice(symbol, price),
        ]);
      }
    } catch (error) {
      reportError(this.logger, error);
    } finally {
      this.busy.delete(symbol);
    }
  }
}
