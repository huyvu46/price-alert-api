import { beforeEach, describe, expect, it, vi } from 'vitest';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

describe('api', () => {
  let calls: string[];
  let respond: (path: string, auth: string | null) => Response;
  let mod: typeof import('./api');

  beforeEach(async () => {
    calls = [];
    vi.resetModules();
    vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
      calls.push(path);
      const auth = new Headers(init.headers).get('authorization');
      await new Promise((resolve) => setTimeout(resolve, 5));
      return respond(path, auth);
    });
    mod = await import('./api');
    mod.setAccessToken('cu');
  });

  // Server chỉ chấp nhận token "moi".
  const serverWithRefresh = (path: string, auth: string | null) => {
    if (path.endsWith('/auth/refresh'))
      return json(200, { accessToken: 'moi' });
    return auth === 'Bearer moi'
      ? json(200, [])
      : json(401, { message: 'Unauthorized' });
  };

  it('token hết hạn thì refresh rồi gửi lại', async () => {
    respond = serverWithRefresh;
    await expect(mod.api.alerts()).resolves.toEqual([]);
    expect(calls).toEqual(['/api/alerts', '/api/auth/refresh', '/api/alerts']);
  });

  it('nhiều request cùng hết hạn thì chỉ refresh một lần', async () => {
    respond = serverWithRefresh;
    await Promise.all([mod.api.alerts(), mod.api.me(), mod.api.alerts()]);
    expect(calls.filter((c) => c.endsWith('/refresh'))).toHaveLength(1);
  });

  it('refresh thất bại thì báo đã hết phiên', async () => {
    respond = () => json(401, { message: 'Unauthorized' });
    const signedOut = vi.fn();
    mod.setSignedOutHandler(signedOut);
    await expect(mod.api.alerts()).rejects.toMatchObject({ status: 401 });
    expect(signedOut).toHaveBeenCalledOnce();
  });

  it('nhập sai mật khẩu khi step-up không bị gửi lại lần hai', async () => {
    respond = () => json(401, { message: 'Email hoặc mật khẩu không đúng' });
    await expect(mod.api.stepUp({ password: 'sai' })).rejects.toThrow(
      'mật khẩu không đúng',
    );
    expect(calls).toEqual(['/api/auth/step-up']);
  });

  it('giữ lại mã lỗi để giao diện biết cần làm gì', async () => {
    respond = () => json(403, { code: 'STEP_UP_REQUIRED', message: 'x' });
    await expect(mod.api.deleteAccount()).rejects.toMatchObject({
      code: 'STEP_UP_REQUIRED',
    });
  });
});
