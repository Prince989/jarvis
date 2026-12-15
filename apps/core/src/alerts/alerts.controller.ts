import { Controller, Get, Inject } from '@nestjs/common';
import type { BlockingAlertPayload } from '@jarvis/shared';
import { ALERT_CHANNEL_ADAPTERS, type AlertChannelAdapter } from './alert-channel.port.js';
import { InMemoryAlertChannelAdapter } from './in-memory-alert.adapter.js';

@Controller('alerts')
export class AlertsController {
  constructor(@Inject(ALERT_CHANNEL_ADAPTERS) private readonly adapters: readonly AlertChannelAdapter[]) {}

  @Get('blocking')
  listBlocking(): readonly BlockingAlertPayload[] {
    const banner = this.adapters.find((adapter) => adapter.channel === 'in-app-banner');
    if (!(banner instanceof InMemoryAlertChannelAdapter)) {
      return [];
    }
    return [...banner.sent];
  }
}
