import { BLOCKING_ALERT_CHANNELS } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { AlertsController } from './alerts.controller.js';
import { InMemoryAlertChannelAdapter } from './in-memory-alert.adapter.js';

describe('AlertsController', () => {
  it('returns recorded in-app blocking alerts', async () => {
    const adapters = BLOCKING_ALERT_CHANNELS.map((channel) => new InMemoryAlertChannelAdapter(channel));
    const controller = new AlertsController(adapters);
    expect(controller.listBlocking()).toEqual([]);
    const banner = adapters.find((adapter) => adapter.channel === 'in-app-banner');
    await banner?.send({
      severity: 'blocking',
      departmentId: 'jarvis',
      cause: 'quota',
      channels: BLOCKING_ALERT_CHANNELS,
      occurredAt: '2026-12-15T00:00:00.000Z',
    });
    const first = controller.listBlocking();
    expect(first).toHaveLength(1);
    expect(first[0]?.departmentId).toBe('jarvis');
    expect(first).not.toBe(banner?.sent);
    await banner?.send({
      severity: 'blocking',
      departmentId: 'product-factory',
      cause: 'later',
      channels: BLOCKING_ALERT_CHANNELS,
      occurredAt: '2026-12-15T00:00:01.000Z',
    });
    expect(first).toHaveLength(1);
    expect(controller.listBlocking()).toHaveLength(2);
  });
});
