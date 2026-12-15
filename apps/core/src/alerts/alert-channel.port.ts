import type { AlertChannel, BlockingAlertPayload, DepartmentId } from '@jarvis/shared';

export interface AlertChannelAdapter {
  readonly channel: AlertChannel;
  send(alert: BlockingAlertPayload): Promise<void>;
}

export interface EmergencyFallbackContext {
  readonly departmentId: DepartmentId;
  readonly cause: string;
  readonly occurredAt: string;
  readonly deepLink?: string;
}

export interface EmergencyFallbackNotifier {
  notifyQuotaExhausted(context: EmergencyFallbackContext): Promise<void>;
}

export const ALERT_CHANNEL_ADAPTERS = Symbol('ALERT_CHANNEL_ADAPTERS');

export const EMERGENCY_FALLBACK_NOTIFIER = Symbol('EMERGENCY_FALLBACK_NOTIFIER');
