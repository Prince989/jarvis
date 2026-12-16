import { Module } from '@nestjs/common';
import { QuotaGovernorService } from './quota-governor.service.js';
import { healthyQuotaSnapshots, QUOTA_SNAPSHOT_PROVIDER } from './quota.tokens.js';

function quotaSnapshotProvider(): () => ReturnType<typeof healthyQuotaSnapshots> {
  return () => healthyQuotaSnapshots();
}

@Module({
  providers: [QuotaGovernorService, { provide: QUOTA_SNAPSHOT_PROVIDER, useFactory: quotaSnapshotProvider }],
  exports: [QuotaGovernorService, QUOTA_SNAPSHOT_PROVIDER],
})
export class QuotaModule {}
