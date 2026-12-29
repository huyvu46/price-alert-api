import { createServer } from 'node:http';
import { connect, createServer as createTcpServer } from 'node:net';
import type { AddressInfo, Socket } from 'node:net';
import { WebSocketServer } from 'ws';

type Reply = { status: number; description?: string };

// Telegram giả: ghi lại tin nhắn, và trả lỗi theo kịch bản của từng test.
export async function startFakeTelegram() {
  const messages: { chat_id: string; text: string }[] = [];
  const sentAt: number[] = []; // thời điểm nhận từng tin
  const replies: Reply[] = []; // lỗi trả về cho các lần gửi kế tiếp
  const updates: object[] = []; // tin nhắn user gửi cho bot
  let sendCalls = 0;

  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      const send = (status: number, json: object) =>
        res.writeHead(status).end(JSON.stringify(json));
      if (req.url?.endsWith('/getMe')) {
        return send(200, { ok: true, result: { username: 'test_bot' } });
      }
      if (req.url?.endsWith('/getUpdates')) {
        const result = updates.splice(0);
        return setTimeout(() => send(200, { ok: true, result }), 50);
      }
      sendCalls++;
      const reply = replies.shift();
      if (reply) {
        return send(reply.status, {
          ok: false,
          description: reply.description,
        });
      }
      messages.push(body);
      sentAt.push(Date.now());
      return send(200, { ok: true, result: {} });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    messages,
    sentAt,
    replies,
    updates,
    sendCalls: () => sendCalls,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

// Binance giả: nhớ các cặp giá được đăng ký, và phát giá khi test yêu cầu.
export async function startFakeBinance() {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise((resolve) => server.once('listening', resolve));
  const streams = new Set<string>();
  let connections = 0;
  server.on('connection', (ws) => {
    connections++;
    streams.clear();
    ws.on('message', (data) => {
      const { method, params, id } = JSON.parse(String(data));
      for (const s of params) {
        if (method === 'SUBSCRIBE') streams.add(s);
        else streams.delete(s);
      }
      ws.send(JSON.stringify({ result: null, id }));
    });
  });
  return {
    url: `ws://127.0.0.1:${(server.address() as AddressInfo).port}`,
    streams,
    connections: () => connections,
    emitPrice: (symbol: string, price: string) => {
      const event = { e: '24hrMiniTicker', s: symbol, c: price };
      server.clients.forEach((ws) => ws.send(JSON.stringify(event)));
    },
    dropConnections: () => server.clients.forEach((ws) => ws.terminate()),
    close: () => {
      server.clients.forEach((ws) => ws.terminate());
      server.close();
    },
  };
}

// Đứng giữa ứng dụng và Redis thật, để test giả lập được lúc Redis sập.
export async function startRedisProxy(target: string) {
  const { hostname, port, pathname } = new URL(target);
  const sockets = new Set<Socket>();
  let down = false;
  const server = createTcpServer((client) => {
    if (down) return client.destroy();
    const upstream = connect(Number(port), hostname);
    for (const [from, to] of [
      [client, upstream],
      [upstream, client],
    ]) {
      sockets.add(from);
      from.pipe(to);
      from.on('error', () => to.destroy());
      from.on('close', () => {
        sockets.delete(from);
        to.destroy();
      });
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `redis://127.0.0.1:${(server.address() as AddressInfo).port}${pathname}`,
    goDown: () => {
      down = true;
      sockets.forEach((socket) => socket.destroy());
    },
    goUp: () => (down = false),
    close: () => {
      sockets.forEach((socket) => socket.destroy());
      server.close();
    },
  };
}
