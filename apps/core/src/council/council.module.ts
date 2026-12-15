import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module.js';
import { readCoreEnv } from '../config/env.js';
import { ExecutorModule } from '../executor/executor.module.js';
import { QuotaModule } from '../quota/quota.module.js';
import { CouncilDiskStore } from './council-disk.store.js';
import { CouncilService } from './council.service.js';
import { COUNCIL_RUNTIME_DIR } from './council.tokens.js';

function councilRuntimeDir(): string {
  return join(readCoreEnv().workspacesDir, '_runtime', 'councils');
}

@Module({
  imports: [QuotaModule, AlertsModule, ExecutorModule],
  providers: [
    CouncilDiskStore,
    CouncilService,
    { provide: COUNCIL_RUNTIME_DIR, useFactory: councilRuntimeDir },
  ],
  exports: [CouncilService],
})
export class CouncilModule {}
