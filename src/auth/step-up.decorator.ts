import { SetMetadata } from '@nestjs/common';

export const STEP_UP_KEY = 'requireStepUp';

// API nhạy cảm: phải vừa nhập lại mật khẩu trong 5 phút gần đây.
export const RequireStepUp = () => SetMetadata(STEP_UP_KEY, true);
