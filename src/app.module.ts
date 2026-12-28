import { Module } from '@nestjs/common';
import { AlertsModule } from './alerts/alerts.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({ imports: [PrismaModule, AlertsModule] })
export class AppModule {}
