import { Module } from '@nestjs/common';
import { QuotaGovernorService } from './quota-governor.service.js';

@Module({
  providers: [QuotaGovernorService],
  exports: [QuotaGovernorService],
})
export class QuotaModule {}
