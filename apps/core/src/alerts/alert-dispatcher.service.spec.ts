import { BLOCKING_ALERT_CHANNELS, type AlertChannel, type BlockingAlertPayload } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import type { AlertChannelAdapter, EmergencyFallbackContext, EmergencyFallbackNotifier } from './alert-channel.port.js';
import { AlertDispatcherService, type AlertDispatchReport, type ChannelDelivery } from './alert-dispatcher.service.js';
import { InMemoryAlertChannelAdapter, InMemoryEmergencyFallbackNotifier } from './in-memory-alert.adapter.js';

const ALERT: BlockingAlertPayload = {
  severity: 'blocking',
  departmentId: 'jarvis',
  cause: 'quota exhausted',
  channels: BLOCKING_ALERT_CHANNELS,
  occurredAt: '2026-12-15T00:00:00.000Z',
  deepLink: '/office/jarvis',
};

describe('AlertDispatcherService', () => {
  it('fans out to every blocking channel', async () => {
    const adapters = BLOCKING_ALERT_CHANNELS.map((channel) => new InMemoryAlertChannelAdapter(channel));
    const dispatcher = service(adapters, new InMemoryEmergencyFallbackNotifier());
    const report = await dispatcher.dispatchBlocking(ALERT);
    expect(report.deliveries.map((delivery) => delivery.status)).toEqual(['sent', 'sent', 'sent']);
    for (const adapter of adapters) {
      expect(adapter.sent).toEqual([ALERT]);
    }
  });

  it('keeps delivering when telegram fails', async () => {
    const push = new InMemoryAlertChannelAdapter('pwa-push');
    const banner = new InMemoryAlertChannelAdapter('in-app-banner');
    const dispatcher = service(
      [new FailingTelegramAdapter(), push, banner],
      new InMemoryEmergencyFallbackNotifier(),
    );
    const report = await dispatcher.dispatchBlocking(ALERT);
    expect(delivery(report, 'telegram')).toEqual({
      channel: 'telegram',
      status: 'failed',
      error: 'telegram down',
    });
    expect(delivery(report, 'pwa-push').status).toBe('sent');
    expect(delivery(report, 'in-app-banner').status).toBe('sent');
    expect(push.sent).toEqual([ALERT]);
    expect(banner.sent).toEqual([ALERT]);
  });

  it('reports a missing adapter', async () => {
    const push = new InMemoryAlertChannelAdapter('pwa-push');
    const banner = new InMemoryAlertChannelAdapter('in-app-banner');
    const dispatcher = service([push, banner], new InMemoryEmergencyFallbackNotifier());
    const report = await dispatcher.dispatchBlocking(ALERT);
    expect(delivery(report, 'telegram').status).toBe('missing-adapter');
    expect(delivery(report, 'pwa-push').status).toBe('sent');
    expect(delivery(report, 'in-app-banner').status).toBe('sent');
  });

  it('notifies emergency fallback and broadcasts a blocking alert', async () => {
    const adapters = BLOCKING_ALERT_CHANNELS.map((channel) => new InMemoryAlertChannelAdapter(channel));
    const fallback = new InMemoryEmergencyFallbackNotifier();
    const dispatcher = service(adapters, fallback);
    const context: EmergencyFallbackContext = {
      departmentId: 'product-factory',
      cause: 'Pro quota exhausted',
      occurredAt: '2026-12-15T00:00:00.000Z',
      deepLink: '/office/product-factory',
    };
    const report = await dispatcher.notifyQuotaExhausted(context);
    expect(fallback.notices).toEqual([context]);
    expect(report.fallback).toEqual({ status: 'sent' });
    expect(report.deliveries.every((item) => item.status === 'sent')).toBe(true);
    for (const adapter of adapters) {
      expect(adapter.sent).toEqual([
        {
          severity: 'blocking',
          departmentId: 'product-factory',
          cause: 'Pro quota exhausted',
          channels: BLOCKING_ALERT_CHANNELS,
          occurredAt: context.occurredAt,
          deepLink: context.deepLink,
        },
      ]);
    }
  });

});

describe('InMemoryEmergencyFallbackNotifier', () => {
  it('refuses a shiadata execution payload', async () => {
    const notifier = new InMemoryEmergencyFallbackNotifier();
    const execution = {
      departmentId: 'shiadata' as const,
      cause: 'run task',
      occurredAt: '2026-12-15T00:00:00.000Z',
      taskRef: 'task-1',
      model: 'free-tier-hydrogen' as const,
    };
    await expect(notifier.notifyQuotaExhausted(execution)).rejects.toThrow(/shiadata execution/);
    expect(notifier.notices).toEqual([]);
  });
});

class FailingTelegramAdapter implements AlertChannelAdapter {
  readonly channel: AlertChannel = 'telegram';

  async send(): Promise<void> {
    throw new Error('telegram down');
  }
}

function service(
  adapters: readonly AlertChannelAdapter[],
  fallback: EmergencyFallbackNotifier,
): AlertDispatcherService {
  return new AlertDispatcherService(adapters, fallback);
}

function delivery(report: AlertDispatchReport, channel: AlertChannel): ChannelDelivery {
  const found = report.deliveries.find((item) => item.channel === channel);
  if (found === undefined) {
    throw new Error(`Missing delivery for ${channel}.`);
  }
  return found;
}
