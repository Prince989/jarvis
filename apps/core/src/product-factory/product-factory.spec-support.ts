import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BLOCKING_ALERT_CHANNELS, type AgyExecutor, type AgyRunRequest, type AgyStreamEvent } from '@jarvis/shared';
import { AlertDispatcherService } from '../alerts/alert-dispatcher.service.js';
import { InMemoryAlertChannelAdapter, InMemoryEmergencyFallbackNotifier } from '../alerts/in-memory-alert.adapter.js';
import { StubAgyExecutor } from '../executor/stub-agy.executor.js';
import { healthyQuotaSnapshots, type QuotaSnapshotProvider } from '../quota/quota.tokens.js';
import { QuotaGovernorService } from '../quota/quota-governor.service.js';
import { ProductFactoryDiskStore } from './product-factory-disk.store.js';
import { ProductFactoryEventsHub } from './product-factory-events.hub.js';
import { ProductFactoryService } from './product-factory.service.js';

export interface FactoryHarness {
  readonly dir: string;
  readonly service: ProductFactoryService;
  readonly disk: ProductFactoryDiskStore;
  readonly stub: StubAgyExecutor;
  readonly prompts: readonly string[];
  readonly taskRefs: readonly string[];
  readonly hub: ProductFactoryEventsHub;
  readonly fallback: InMemoryEmergencyFallbackNotifier;
  readonly adapters: readonly InMemoryAlertChannelAdapter[];
  cleanup(): Promise<void>;
}

export interface FactoryHooks {
  readonly executor?: AgyExecutor;
  readonly onRun?: (request: AgyRunRequest) => void;
  readonly afterRun?: (request: AgyRunRequest) => void;
}

export async function openFactory(
  snapshots: QuotaSnapshotProvider = () => healthyQuotaSnapshots(),
  alerts?: AlertDispatcherService,
  hooks?: FactoryHooks,
): Promise<FactoryHarness> {
  const dir = await mkdtemp(join(tmpdir(), 'jarvis-factory-'));
  const stub = new StubAgyExecutor();
  const prompts: string[] = [];
  const taskRefs: string[] = [];
  const executor: AgyExecutor = {
    async *run(request: AgyRunRequest): AsyncIterable<AgyStreamEvent> {
      prompts.push(request.prompt);
      taskRefs.push(request.taskRef);
      hooks?.onRun?.(request);
      const inner = hooks?.executor ?? stub;
      for await (const event of inner.run(request)) {
        if (event.kind === 'end' || event.kind === 'error') hooks?.afterRun?.(request);
        yield event;
        if (event.kind === 'end' || event.kind === 'error') return;
      }
      hooks?.afterRun?.(request);
    },
  };
  const adapters = BLOCKING_ALERT_CHANNELS.map((channel) => new InMemoryAlertChannelAdapter(channel));
  const fallback = new InMemoryEmergencyFallbackNotifier();
  const dispatcher = alerts ?? new AlertDispatcherService(adapters, fallback);
  const disk = new ProductFactoryDiskStore(dir);
  const hub = new ProductFactoryEventsHub();
  const service = new ProductFactoryService(executor, new QuotaGovernorService(), dispatcher, disk, snapshots, hub);
  return {
    dir,
    service,
    disk,
    stub,
    prompts,
    taskRefs,
    hub,
    fallback,
    adapters,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}
