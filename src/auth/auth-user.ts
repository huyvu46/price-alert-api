import { Role } from '../generated/prisma/enums.js';

// Thông tin user lấy từ access token, gắn vào request.user.
export interface AuthUser {
  id: string;
  role: Role;
  // Thời điểm (giây) user vừa nhập lại mật khẩu. Không có nếu chưa step-up.
  stepUpAt?: number;
}

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  stepUpAt?: number;
}
