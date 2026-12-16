import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module.js';
import { readCoreEnv } from '../config/env.js';
import { ExecutorModule } from '../executor/executor.module.js';
import { QuotaModule } from '../quota/quota.module.js';
import { MeetingEventsHub } from './meeting-events.hub.js';
import { MeetingDiskStore } from './meeting-disk.store.js';
import { MEETING_RUNTIME_DIR } from './meeting.tokens.js';
import { MeetingsController } from './meetings.controller.js';
import { MeetingsService } from './meetings.service.js';

function meetingRuntimeDir(): string {
  return join(readCoreEnv().workspacesDir, '_runtime', 'meetings');
}

@Module({
  imports: [QuotaModule, AlertsModule, ExecutorModule],
  controllers: [MeetingsController],
  providers: [
    MeetingDiskStore,
    MeetingEventsHub,
    MeetingsService,
    { provide: MEETING_RUNTIME_DIR, useFactory: meetingRuntimeDir },
  ],
  exports: [MeetingsService],
})
export class MeetingsModule {}
