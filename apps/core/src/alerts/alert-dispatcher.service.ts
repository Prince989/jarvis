import { Inject, Injectable } from '@nestjs/common';
import {
  BLOCKING_ALERT_CHANNELS,
  isDepartmentId,
  type AlertChannel,
  type BlockingAlertPayload,
} from '@jarvis/shared';
import {
  ALERT_CHANNEL_ADAPTERS,
  EMERGENCY_FALLBACK_NOTIFIER,
  type AlertChannelAdapter,
  type EmergencyFallbackContext,
  type EmergencyFallbackNotifier,
} from './alert-channel.port.js';

export type ChannelDeliveryStatus = 'sent' | 'failed' | 'missing-adapter';

export interface ChannelDelivery {
  readonly channel: AlertChannel;
  readonly status: ChannelDeliveryStatus;
  readonly error?: string;
}

export interface AlertDispatchReport {
  readonly deliveries: readonly ChannelDelivery[];
}

export interface FallbackDelivery {
  readonly status: 'sent' | 'failed';
  readonly error?: string;
}

export interface QuotaExhaustedReport {
  readonly deliveries: readonly ChannelDelivery[];
  readonly fallback: FallbackDelivery;
}

@Injectable()
export class AlertDispatcherService {
  private readonly adaptersByChannel: ReadonlyMap<AlertChannel, AlertChannelAdapter>;

  constructor(
    @Inject(ALERT_CHANNEL_ADAPTERS) adapters: readonly AlertChannelAdapter[],
    @Inject(EMERGENCY_FALLBACK_NOTIFIER) private readonly fallback: EmergencyFallbackNotifier,
  ) {
    this.adaptersByChannel = indexAdapters(adapters);
  }

  async dispatchBlocking(alert: BlockingAlertPayload): Promise<AlertDispatchReport> {
    if (alert.severity !== 'blocking') {
      throw new Error(`Blocking alert severity must be blocking. Received ${String(alert.severity)}.`);
    }
    const results = await Promise.allSettled(
      BLOCKING_ALERT_CHANNELS.map((channel) => this.deliver(channel, alert)),
    );
    return { deliveries: settleDeliveries(results) };
  }

  async notifyQuotaExhausted(context: EmergencyFallbackContext): Promise<QuotaExhaustedReport> {
    const projected = projectFallbackContext(context);
    const [fallbackResult, dispatchResult] = await Promise.allSettled([
      this.fallback.notifyQuotaExhausted(projected),
      this.dispatchBlocking(blockingAlert(projected)),
    ]);
    if (dispatchResult.status === 'rejected') {
      throw new Error(errorMessage(dispatchResult.reason));
    }
    return {
      deliveries: dispatchResult.value.deliveries,
      fallback:
        fallbackResult.status === 'fulfilled'
          ? { status: 'sent' }
          : { status: 'failed', error: errorMessage(fallbackResult.reason) },
    };
  }

  private async deliver(channel: AlertChannel, alert: BlockingAlertPayload): Promise<ChannelDelivery> {
    const adapter = this.adaptersByChannel.get(channel);
    if (adapter === undefined) {
      return { channel, status: 'missing-adapter' };
    }
    await adapter.send(alert);
    return { channel, status: 'sent' };
  }
}

function indexAdapters(
  adapters: readonly AlertChannelAdapter[],
): Map<AlertChannel, AlertChannelAdapter> {
  const indexed = new Map<AlertChannel, AlertChannelAdapter>();
  for (const adapter of adapters) {
    if (indexed.has(adapter.channel)) {
      throw new Error(`Duplicate alert adapter for channel ${adapter.channel}.`);
    }
    indexed.set(adapter.channel, adapter);
  }
  return indexed;
}

function projectFallbackContext(context: EmergencyFallbackContext): EmergencyFallbackContext {
  if (typeof context.departmentId !== 'string' || !isDepartmentId(context.departmentId)) {
    throw new Error(`Invalid department: ${String(context.departmentId)}.`);
  }
  if ('taskRef' in context || 'model' in context) {
    throw new Error('Emergency Fallback refuses execution payloads.');
  }
  return {
    departmentId: context.departmentId,
    cause: context.cause,
    occurredAt: context.occurredAt,
    ...(context.deepLink !== undefined ? { deepLink: context.deepLink } : {}),
  };
}

function settleDeliveries(
  results: readonly PromiseSettledResult<ChannelDelivery>[],
): readonly ChannelDelivery[] {
  const deliveries: ChannelDelivery[] = [];
  for (let index = 0; index < BLOCKING_ALERT_CHANNELS.length; index += 1) {
    const channel = BLOCKING_ALERT_CHANNELS[index];
    const result = results[index];
    if (channel === undefined || result === undefined) {
      throw new Error('Blocking channel delivery is missing.');
    }
    if (result.status === 'fulfilled') {
      deliveries.push(result.value);
      continue;
    }
    deliveries.push({
      channel,
      status: 'failed',
      error: errorMessage(result.reason),
    });
  }
  return deliveries;
}

function blockingAlert(context: EmergencyFallbackContext): BlockingAlertPayload {
  const alert: BlockingAlertPayload = {
    severity: 'blocking',
    departmentId: context.departmentId,
    cause: context.cause,
    channels: BLOCKING_ALERT_CHANNELS,
    occurredAt: context.occurredAt,
  };
  if (context.deepLink === undefined) {
    return alert;
  }
  return { ...alert, deepLink: context.deepLink };
}

function errorMessage(error: unknown): string {
  if (typeof error === 'string' && error.trim() !== '') {
    return error;
  }
  if (error instanceof Error && error.message.trim() !== '') {
    return error.message;
  }
  return 'Alert delivery failed.';
}
