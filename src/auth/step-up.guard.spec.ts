import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthUser } from './auth-user.js';
import { RequireStepUp } from './step-up.decorator.js';
import { StepUpGuard } from './step-up.guard.js';

class FakeController {
  @RequireStepUp()
  sensitive() {}

  normal() {}
}

// Giả lập phần thông tin request mà Nest đưa cho guard.
const contextOf = (method: 'sensitive' | 'normal', stepUpAt?: number) => {
  const user: AuthUser = { id: 'u1', role: 'USER', stepUpAt };
  return {
    getHandler: () => FakeController.prototype[method],
    getClass: () => FakeController,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
};

describe('StepUpGuard', () => {
  const guard = new StepUpGuard(new Reflector());
  const NOW = 1_800_000_000; // giây

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW * 1000);
  });
  afterEach(() => vi.useRealTimers());

  it('API thường thì cho qua dù chưa step-up', () => {
    expect(guard.canActivate(contextOf('normal'))).toBe(true);
  });

  it('vừa step-up xong thì cho qua', () => {
    expect(guard.canActivate(contextOf('sensitive', NOW))).toBe(true);
  });

  // BÀI TẬP 2: viết 3 test cho API 'sensitive', chú ý đúng ranh giới 300 giây.
  // Kiểm tra bị chặn bằng: expect(() => guard.canActivate(...)).toThrow()
  it.todo('chưa step-up lần nào thì bị chặn');
  it.todo('step-up đúng 300 giây trước thì vẫn cho qua');
  it.todo('step-up 301 giây trước thì bị chặn');
});
