import { Module } from '@nestjs/common';
import { AlertsModule } from './alerts/alerts.module.js';
import { CouncilModule } from './council/council.module.js';
import { ExecutorModule } from './executor/executor.module.js';
import { HealthController } from './health.controller.js';
import { IcmModule } from './icm/icm.module.js';
import { MeetingsModule } from './meetings/meetings.module.js';
import { ProductFactoryModule } from './product-factory/product-factory.module.js';
import { QuotaModule } from './quota/quota.module.js';

@Module({
  imports: [IcmModule, QuotaModule, AlertsModule, ExecutorModule, CouncilModule, MeetingsModule, ProductFactoryModule],
  controllers: [HealthController],
})
export class AppModule {}
