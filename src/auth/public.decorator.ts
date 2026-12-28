import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

// Mặc định mọi API đều cần đăng nhập. API nào mở thì phải ghi rõ @Public().
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
