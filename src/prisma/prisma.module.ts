import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

// @Global: module nào cũng inject được PrismaService mà không cần import lại.
@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
