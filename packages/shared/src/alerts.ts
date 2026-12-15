import type { DepartmentId } from './departments.js';

export type AlertSeverity = 'info' | 'warning' | 'blocking';

export type AlertChannel = 'telegram' | 'pwa-push' | 'in-app-banner';

export const BLOCKING_ALERT_CHANNELS = Object.freeze([
  'telegram',
  'pwa-push',
  'in-app-banner',
] as const);

export interface BlockingAlertPayload {
  readonly severity: 'blocking';
  readonly departmentId: DepartmentId;
  readonly cause: string;
  readonly channels: typeof BLOCKING_ALERT_CHANNELS;
  readonly occurredAt: string;
  readonly deepLink?: string;
}
