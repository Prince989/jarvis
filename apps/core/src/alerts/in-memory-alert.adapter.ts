import { Injectable } from '@nestjs/common';
import type { AlertChannel, BlockingAlertPayload } from '@jarvis/shared';
import type {
  AlertChannelAdapter,
  EmergencyFallbackContext,
  EmergencyFallbackNotifier,
} from './alert-channel.port.js';

export class InMemoryAlertChannelAdapter implements AlertChannelAdapter {
  readonly sent: BlockingAlertPayload[] = [];

  constructor(readonly channel: AlertChannel) {}

  async send(alert: BlockingAlertPayload): Promise<void> {
    this.sent.push(alert);
  }
}

@Injectable()
export class InMemoryEmergencyFallbackNotifier implements EmergencyFallbackNotifier {
  readonly notices: EmergencyFallbackContext[] = [];

  async notifyQuotaExhausted(context: EmergencyFallbackContext): Promise<void> {
    if (isShiadataExecution(context)) {
      throw new Error('Emergency Fallback refuses shiadata execution.');
    }
    this.notices.push(context);
  }
}

function isShiadataExecution(context: EmergencyFallbackContext): boolean {
  if (context.departmentId !== 'shiadata') {
    return false;
  }
  return hasOwn(context, 'taskRef') || hasOwn(context, 'model');
}

function hasOwn(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}
