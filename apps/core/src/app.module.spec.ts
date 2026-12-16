import 'reflect-metadata';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { AlertsController } from './alerts/alerts.controller.js';
import { AlertDispatcherService } from './alerts/alert-dispatcher.service.js';
import { AppModule } from './app.module.js';
import { COUNCIL_RUNTIME_DIR } from './council/council.tokens.js';
import { CouncilService } from './council/council.service.js';
import { AGY_EXECUTOR } from './executor/executor.tokens.js';
import { StubAgyExecutor } from './executor/stub-agy.executor.js';
import { IcmService } from './icm/icm.service.js';
import { MeetingsController } from './meetings/meetings.controller.js';
import { MeetingsModule } from './meetings/meetings.module.js';
import { MEETING_RUNTIME_DIR } from './meetings/meeting.tokens.js';
import { MeetingsService } from './meetings/meetings.service.js';
import { ProductFactoryController } from './product-factory/product-factory.controller.js';
import { ProductFactoryModule } from './product-factory/product-factory.module.js';
import { PRODUCT_FACTORY_RUNTIME_DIR } from './product-factory/product-factory.tokens.js';
import { ProductFactoryService } from './product-factory/product-factory.service.js';
import { QuotaModule } from './quota/quota.module.js';
import { QUOTA_SNAPSHOT_PROVIDER } from './quota/quota.tokens.js';
import { QuotaGovernorService } from './quota/quota-governor.service.js';

describe('AppModule', () => {
  it('resolves the step 1.2 providers', async () => {
    const app = await NestFactory.createApplicationContext(AppModule, { logger: false, abortOnError: false });
    try {
      expect(app.get(QuotaGovernorService)).toBeInstanceOf(QuotaGovernorService);
      expect(app.get(AlertDispatcherService)).toBeInstanceOf(AlertDispatcherService);
      expect(app.get(AGY_EXECUTOR)).toBeInstanceOf(StubAgyExecutor);
      expect(app.get(IcmService)).toBeInstanceOf(IcmService);
      expect(app.get(CouncilService)).toBeInstanceOf(CouncilService);
      expect(app.get(MeetingsService)).toBeInstanceOf(MeetingsService);
      expect(app.get(ProductFactoryService)).toBeInstanceOf(ProductFactoryService);
      expect(app.get(ProductFactoryController)).toBeInstanceOf(ProductFactoryController);
      expect(app.get(MeetingsController)).toBeInstanceOf(MeetingsController);
      const quota = app.select(QuotaModule).get(QUOTA_SNAPSHOT_PROVIDER);
      expect(app.select(MeetingsModule).get(QUOTA_SNAPSHOT_PROVIDER)).toBe(quota);
      expect(app.select(ProductFactoryModule).get(QUOTA_SNAPSHOT_PROVIDER)).toBe(quota);
      expect(app.get(AlertsController)).toBeInstanceOf(AlertsController);
    } finally {
      await app.close();
    }
  });

  it('reads WORKSPACES_DIR when the application context is created', async () => {
    const previous = process.env.WORKSPACES_DIR;
    const first = await mkdtemp(join(tmpdir(), 'jarvis-ws-a-'));
    const second = await mkdtemp(join(tmpdir(), 'jarvis-ws-b-'));
    try {
      process.env.WORKSPACES_DIR = first;
      const app1 = await NestFactory.createApplicationContext(AppModule, { logger: false, abortOnError: false });
      const path1: unknown = app1.get(COUNCIL_RUNTIME_DIR);
      const meeting1: unknown = app1.get(MEETING_RUNTIME_DIR);
      const factory1: unknown = app1.get(PRODUCT_FACTORY_RUNTIME_DIR);
      await app1.close();
      process.env.WORKSPACES_DIR = second;
      const app2 = await NestFactory.createApplicationContext(AppModule, { logger: false, abortOnError: false });
      const path2: unknown = app2.get(COUNCIL_RUNTIME_DIR);
      const meeting2: unknown = app2.get(MEETING_RUNTIME_DIR);
      const factory2: unknown = app2.get(PRODUCT_FACTORY_RUNTIME_DIR);
      await app2.close();
      expect(path1).toBe(join(resolve(first), '_runtime', 'councils'));
      expect(path2).toBe(join(resolve(second), '_runtime', 'councils'));
      expect(meeting1).toBe(join(resolve(first), '_runtime', 'meetings'));
      expect(meeting2).toBe(join(resolve(second), '_runtime', 'meetings'));
      expect(factory1).toBe(join(resolve(first), '_runtime', 'product-factory'));
      expect(factory2).toBe(join(resolve(second), '_runtime', 'product-factory'));
    } finally {
      if (previous === undefined) {
        delete process.env.WORKSPACES_DIR;
      } else {
        process.env.WORKSPACES_DIR = previous;
      }
      await rm(first, { recursive: true, force: true });
      await rm(second, { recursive: true, force: true });
    }
  });
});
