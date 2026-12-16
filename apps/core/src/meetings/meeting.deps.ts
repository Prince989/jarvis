import type { AgyExecutor } from '@jarvis/shared';
import { AlertDispatcherService } from '../alerts/alert-dispatcher.service.js';
import { QuotaGovernorService } from '../quota/quota-governor.service.js';
import { MeetingEventsHub } from './meeting-events.hub.js';
import { MeetingDiskStore } from './meeting-disk.store.js';
import type { QuotaSnapshotProvider } from '../quota/quota.tokens.js';

export interface MeetingTurnDeps {
  readonly executor: AgyExecutor;
  readonly quota: QuotaGovernorService;
  readonly alerts: AlertDispatcherService;
  readonly disk: MeetingDiskStore;
  readonly hub: MeetingEventsHub;
  readonly snapshots: QuotaSnapshotProvider;
}
