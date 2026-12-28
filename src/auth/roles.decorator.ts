import { SetMetadata } from '@nestjs/common';
import { Role } from '../generated/prisma/enums.js';

export const ROLES_KEY = 'roles';

// Ví dụ: @Roles(Role.ADMIN)
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
