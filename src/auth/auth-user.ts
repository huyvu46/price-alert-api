import { Role } from '../generated/prisma/enums.js';

// Thông tin user lấy từ access token, gắn vào request.user.
export interface AuthUser {
  id: string;
  role: Role;
}

export interface AccessTokenPayload {
  sub: string;
  role: Role;
}
