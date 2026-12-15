import { Module } from '@nestjs/common';
import { BLOCKING_ALERT_CHANNELS } from '@jarvis/shared';
import { ALERT_CHANNEL_ADAPTERS, EMERGENCY_FALLBACK_NOTIFIER } from './alert-channel.port.js';
import { AlertDispatcherService } from './alert-dispatcher.service.js';
import { AlertsController } from './alerts.controller.js';
import {
  InMemoryAlertChannelAdapter,
  InMemoryEmergencyFallbackNotifier,
} from './in-memory-alert.adapter.js';

function inMemoryAdapters(): InMemoryAlertChannelAdapter[] {
  return BLOCKING_ALERT_CHANNELS.map((channel) => new InMemoryAlertChannelAdapter(channel));
}

@Module({
  controllers: [AlertsController],
  providers: [
    AlertDispatcherService,
    { provide: ALERT_CHANNEL_ADAPTERS, useFactory: inMemoryAdapters },
    { provide: EMERGENCY_FALLBACK_NOTIFIER, useClass: InMemoryEmergencyFallbackNotifier },
  ],
  exports: [AlertDispatcherService],
})
export class AlertsModule {}
