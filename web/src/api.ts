// Lớp gọi API duy nhất của ứng dụng. Access token chỉ nằm trong bộ nhớ: tải lại
// trang thì mất, và được lấy lại nhờ refresh token trong cookie HttpOnly mà
// JavaScript không đọc được.

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

const TOKEN_LIFETIME_MS = 14 * 60 * 1000; // server cho 15 phút, trừ hao 1 phút

let accessToken: string | null = null;
let tokenAt = 0;
let onSignedOut = () => {};

export function setAccessToken(token: string | null): void {
  accessToken = token;
  tokenAt = Date.now();
}

// Gọi khi phiên đăng nhập không còn cứu được nữa.
export function setSignedOutHandler(handler: () => void): void {
  onSignedOut = handler;
}

async function send<T>(method: string, path: string, body?: object) {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body && { 'content-type': 'application/json' }),
        ...(accessToken && { authorization: `Bearer ${accessToken}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      0,
      'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
    );
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw toError(res.status, json);
  return json as T;
}

function toError(
  status: number,
  json: { message?: string | string[]; code?: string } | null,
): ApiError {
  if (status === 429 && json?.message?.toString().includes('Throttler')) {
    return new ApiError(429, 'Thao tác quá nhanh. Chờ một phút rồi thử lại.');
  }
  if (status >= 500 || !json?.message) {
    return new ApiError(status, 'Máy chủ đang gặp lỗi. Thử lại sau ít phút.');
  }
  const message = [json.message].flat().join('. ');
  return new ApiError(status, message, json.code);
}

// Refresh token chỉ dùng được một lần. Gửi trùng, server sẽ tưởng bị đánh cắp và
// huỷ cả phiên. Vì vậy phải chặn ở hai mức:
//  - trong một tab: các request cùng dùng chung một lần refresh đang chạy;
//  - giữa các tab: Web Locks bắt chúng xếp hàng, tab sau dùng cookie mới.
let refreshing: Promise<void> | null = null;

export function refreshSession(): Promise<void> {
  refreshing ??= withTabLock(async () => {
    const res = await send<{ accessToken: string }>('POST', '/auth/refresh');
    setAccessToken(res.accessToken);
  }).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

function withTabLock(task: () => Promise<void>): Promise<void> {
  // Web Locks chỉ có ở HTTPS và localhost.
  if (!globalThis.navigator?.locks) return task();
  return navigator.locks.request('refresh-session', task) as Promise<void>;
}

async function request<T>(method: string, path: string, body?: object) {
  const usedToken = accessToken;
  try {
    return await send<T>(method, path, body);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    // Trong lúc chờ, request khác có thể đã lấy được token mới rồi.
    if (accessToken === usedToken) {
      try {
        await refreshSession();
      } catch (refreshError) {
        if (refreshError instanceof ApiError && refreshError.status === 401) {
          onSignedOut();
        }
        throw refreshError;
      }
    }
    return send<T>(method, path, body);
  }
}

export type Direction = 'ABOVE' | 'BELOW';

export interface Alert {
  id: string;
  symbol: string;
  threshold: number;
  direction: Direction;
  repeat: boolean;
  active: boolean;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export type AlertInput = Pick<
  Alert,
  'symbol' | 'threshold' | 'direction' | 'repeat'
>;

export interface Me {
  id: string;
  email: string;
  role: 'USER' | 'ADMIN';
  totpEnabled: boolean;
  telegramLinked: boolean;
}

export interface Notification {
  id: string;
  message: string;
  status: 'PENDING' | 'SENT' | 'FAILED';
  createdAt: string;
}

export interface AdminUser {
  id: string;
  email: string;
  role: Me['role'];
  totpEnabled: boolean;
  alertCount: number;
}

export interface Credentials {
  email: string;
  password: string;
  code?: string;
}

// Các API nhận mật khẩu gọi thẳng send(): 401 ở đây là sai mật khẩu, không phải
// hết phiên. Nếu tự refresh rồi gửi lại, một lần gõ sai sẽ bị tính thành hai.
async function authenticate(path: string, body: object): Promise<void> {
  const res = await send<{ accessToken: string }>('POST', path, body);
  setAccessToken(res.accessToken);
}

export const api = {
  register: (body: Credentials) => authenticate('/auth/register', body),
  login: (body: Credentials) => authenticate('/auth/login', body),
  stepUp: async (body: Omit<Credentials, 'email'>) => {
    if (Date.now() - tokenAt > TOKEN_LIFETIME_MS) await refreshSession();
    await authenticate('/auth/step-up', body);
  },
  logout: async () => {
    await send<null>('POST', '/auth/logout');
    setAccessToken(null);
  },

  me: () => request<Me>('GET', '/auth/me'),
  changeEmail: (email: string) =>
    request<null>('PATCH', '/auth/me/email', { email }),
  deleteAccount: () => request<null>('DELETE', '/auth/me'),
  setupTotp: () =>
    request<{ secret: string; otpauthUrl: string }>(
      'POST',
      '/auth/me/2fa/setup',
    ),
  enableTotp: (code: string) =>
    request<null>('POST', '/auth/me/2fa/enable', { code }),
  disableTotp: () => request<null>('POST', '/auth/me/2fa/disable'),
  linkTelegram: () =>
    request<{ url: string }>('POST', '/auth/me/telegram/link'),
  unlinkTelegram: () => request<null>('DELETE', '/auth/me/telegram'),

  alerts: () => request<Alert[]>('GET', '/alerts'),
  createAlert: (body: AlertInput) => request<Alert>('POST', '/alerts', body),
  updateAlert: (id: string, body: Partial<AlertInput>) =>
    request<Alert>('PATCH', `/alerts/${id}`, body),
  deleteAlert: (id: string) => request<null>('DELETE', `/alerts/${id}`),
  prices: (symbols: string[]) =>
    request<{ symbol: string; price: string }[]>(
      'GET',
      `/prices?symbols=${symbols.join(',')}`,
    ),
  notifications: (cursor: string | null) =>
    request<{ items: Notification[]; nextCursor: string | null }>(
      'GET',
      cursor ? `/notifications?cursor=${cursor}` : '/notifications',
    ),
  adminUsers: () => request<AdminUser[]>('GET', '/admin/users'),
};
