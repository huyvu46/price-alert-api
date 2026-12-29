import type { IncomingMessage, ServerResponse } from 'node:http';
import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../auth/auth-user.js';

type LoggedRequest = IncomingMessage & { id: string; user?: AuthUser };

// Mã do nginx tạo. Lần theo một request từ nginx đến API bằng cùng một mã.
function requestId(req: IncomingMessage, res: ServerResponse): string {
  const header = req.headers['x-request-id'];
  const valid = typeof header === 'string' && /^[\w-]{8,64}$/.test(header);
  const id = valid ? header : randomUUID();
  res.setHeader('X-Request-Id', id); // user báo lỗi kèm mã này là tìm ra ngay
  return id;
}

const level = () => {
  if (process.env.LOG_LEVEL) return process.env.LOG_LEVEL;
  return process.env.NODE_ENV === 'test' ? 'silent' : 'info';
};

@Module({
  imports: [
    LoggerModule.forRootAsync({
      useFactory: () => ({
        pinoHttp: {
          level: level(),
          genReqId: requestId,
          // Chỉ ghi những gì cần. Không ghi header, vì header chứa token và cookie.
          serializers: {
            req: (req: { id: string; method: string; url: string }) => ({
              id: req.id,
              method: req.method,
              url: req.url,
            }),
            res: (res: { statusCode: number }) => ({
              statusCode: res.statusCode,
            }),
          },
          customSuccessObject: (req, _res, value: object) => ({
            ...value,
            userId: (req as LoggedRequest).user?.id,
          }),
          customLogLevel: (_req, res, error) =>
            error || res.statusCode >= 500 ? 'error' : 'info',
          autoLogging: {
            // Docker gọi health liên tục, ghi lại chỉ làm rối log.
            ignore: (req) => req.url?.startsWith('/health') ?? false,
          },
          // Ở máy dev thì in màu cho dễ đọc. Production giữ JSON để máy đọc.
          transport:
            process.env.NODE_ENV === 'production'
              ? undefined
              : { target: 'pino-pretty', options: { singleLine: true } },
        },
      }),
    }),
  ],
})
export class LoggingModule {}
