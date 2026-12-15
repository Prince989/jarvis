import { BLOCKING_ALERT_CHANNELS, type AlertChannel, type BlockingAlertPayload } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import type { AlertChannelAdapter, EmergencyFallbackNotifier } from './alert-channel.port.js';
import { AlertDispatcherService } from './alert-dispatcher.service.js';
import { InMemoryAlertChannelAdapter, InMemoryEmergencyFallbackNotifier } from './in-memory-alert.adapter.js';

const ALERT: BlockingAlertPayload = {
  severity: 'blocking',
  departmentId: 'jarvis',
  cause: 'quota exhausted',
  channels: BLOCKING_ALERT_CHANNELS,
  occurredAt: '2026-12-15T00:00:00.000Z',
};

describe('AlertDispatcherService guards', () => {
  it('broadcasts when the fallback notifier throws', async () => {
    const adapters = BLOCKING_ALERT_CHANNELS.map((channel) => new InMemoryAlertChannelAdapter(channel));
    const dispatcher = new AlertDispatcherService(adapters, new FailingFallback());
    const report = await dispatcher.notifyQuotaExhausted({
      departmentId: 'jarvis',
      cause: 'Pro quota exhausted',
      occurredAt: '2026-12-15T00:00:00.000Z',
    });
    expect(report.fallback).toEqual({ status: 'failed', error: 'fallback down' });
    expect(report.deliveries.map((item) => item.status)).toEqual(['sent', 'sent', 'sent']);
    for (const adapter of adapters) {
      expect(adapter.sent).toHaveLength(1);
    }
  });

  it('rejects an execution payload before calling the fallback', async () => {
    const adapters = BLOCKING_ALERT_CHANNELS.map((channel) => new InMemoryAlertChannelAdapter(channel));
    const fallback = new RecordingFallback();
    const dispatcher = new AlertDispatcherService(adapters, fallback);
    const execution = {
      departmentId: 'shiadata' as const,
      cause: 'run task',
      occurredAt: '2026-12-15T00:00:00.000Z',
      taskRef: 'task-1',
      model: 'hydrogen-high' as const,
    };
    await expect(dispatcher.notifyQuotaExhausted(execution)).rejects.toThrow(/execution payloads/);
    expect(fallback.calls).toBe(0);
    for (const adapter of adapters) {
      expect(adapter.sent).toEqual([]);
    }
  });

  it('rejects a duplicate channel adapter', () => {
    expect(
      () =>
        new AlertDispatcherService(
          [new InMemoryAlertChannelAdapter('telegram'), new InMemoryAlertChannelAdapter('telegram')],
          new InMemoryEmergencyFallbackNotifier(),
        ),
    ).toThrow(/Duplicate alert adapter for channel telegram/);
  });

  it('rejects a non-blocking severity', async () => {
    const dispatcher = new AlertDispatcherService(
      [new InMemoryAlertChannelAdapter('telegram')],
      new InMemoryEmergencyFallbackNotifier(),
    );
    const severity: unknown = 'warning';
    // Forged severity: only a blocking alert may be dispatched.
    const forged = { ...ALERT, severity: severity as BlockingAlertPayload['severity'] };
    await expect(dispatcher.dispatchBlocking(forged)).rejects.toThrow(/must be blocking/);
  });

  it('preserves a string rejection from a channel', async () => {
    const dispatcher = new AlertDispatcherService(
      [
        new StringFailureAdapter(),
        new InMemoryAlertChannelAdapter('pwa-push'),
        new InMemoryAlertChannelAdapter('in-app-banner'),
      ],
      new InMemoryEmergencyFallbackNotifier(),
    );
    const report = await dispatcher.dispatchBlocking(ALERT);
    const telegram = report.deliveries.find((item) => item.channel === 'telegram');
    expect(telegram).toEqual({ channel: 'telegram', status: 'failed', error: 'plain failure' });
  });
});

class StringFailureAdapter implements AlertChannelAdapter {
  readonly channel: AlertChannel = 'telegram';

  async send(): Promise<void> {
    throw 'plain failure';
  }
}

class FailingFallback implements EmergencyFallbackNotifier {
  async notifyQuotaExhausted(): Promise<void> {
    throw new Error('fallback down');
  }
}

class RecordingFallback implements EmergencyFallbackNotifier {
  calls = 0;

  async notifyQuotaExhausted(): Promise<void> {
    this.calls += 1;
  }
}
