import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  BLOCKING_ALERT_CHANNELS,
  type AgyExecutor,
  type AgyRunRequest,
  type AgyStreamEvent,
  type CouncilRunRequest,
  type CouncilSeatConfig,
  type DepartmentId,
  type ExecutionModelTier,
  type QuotaSnapshot,
} from '@jarvis/shared';
import { AlertDispatcherService } from '../alerts/alert-dispatcher.service.js';
import {
  InMemoryAlertChannelAdapter,
  InMemoryEmergencyFallbackNotifier,
} from '../alerts/in-memory-alert.adapter.js';
import { StubAgyExecutor } from '../executor/stub-agy.executor.js';
import { QuotaGovernorService } from '../quota/quota-governor.service.js';
import { CouncilDiskStore } from './council-disk.store.js';
import { CouncilService } from './council.service.js';

export const EVALUATED_AT = '2026-12-15T00:00:00.000Z';

export interface CouncilHarness {
  readonly dir: string;
  readonly service: CouncilService;
  readonly stub: StubAgyExecutor;
  readonly prompts: readonly string[];
  readonly taskRefs: readonly string[];
  readonly fallback: InMemoryEmergencyFallbackNotifier;
  readonly adapters: readonly InMemoryAlertChannelAdapter[];
  cleanup(): Promise<void>;
}

export async function openCouncil(
  store?: (dir: string) => CouncilDiskStore,
  stream?: (request: AgyRunRequest) => AsyncIterable<AgyStreamEvent>,
): Promise<CouncilHarness> {
  const dir = await mkdtemp(join(tmpdir(), 'jarvis-council-'));
  const stub = new StubAgyExecutor();
  const prompts: string[] = [];
  const taskRefs: string[] = [];
  const executor: AgyExecutor = {
    async *run(request: AgyRunRequest): AsyncIterable<AgyStreamEvent> {
      prompts.push(request.prompt);
      taskRefs.push(request.taskRef);
      if (stream !== undefined) {
        yield* stream(request);
        return;
      }
      yield* stub.run(request);
    },
  };
  const adapters = BLOCKING_ALERT_CHANNELS.map((channel) => new InMemoryAlertChannelAdapter(channel));
  const fallback = new InMemoryEmergencyFallbackNotifier();
  const service = new CouncilService(
    executor,
    new QuotaGovernorService(),
    new AlertDispatcherService(adapters, fallback),
    store === undefined ? new CouncilDiskStore(dir) : store(dir),
  );
  return {
    dir,
    service,
    stub,
    prompts,
    taskRefs,
    fallback,
    adapters,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}

export function seat(seatId: string, model: ExecutionModelTier = 'argon'): CouncilSeatConfig {
  return { seatId, role: `role-${seatId}`, model, directive: `directive-${seatId}` };
}

export function councilRequest(overrides: Partial<CouncilRunRequest> = {}): CouncilRunRequest {
  return {
    runId: 'run1',
    departmentId: 'jarvis',
    topic: 'Choose a queue',
    problemStatement: 'Pick a durable queue.',
    seats: [seat('seat-a'), seat('seat-b'), seat('seat-c')],
    synthesizerModel: 'argon',
    evaluatedAt: EVALUATED_AT,
    ...overrides,
  };
}

export function snapshots(departmentId: DepartmentId, percent: number): readonly QuotaSnapshot[] {
  return (['5h', 'weekly'] as const).map((windowKind) => ({
    departmentId,
    windowKind,
    limit: 100,
    used: percent,
    capturedAt: EVALUATED_AT,
    resetsAt: '2026-12-16T00:00:00.000Z',
  }));
}

export function script(text: string): readonly AgyStreamEvent[] {
  return [
    { kind: 'data', data: text },
    { kind: 'end', exitCode: 0 },
  ];
}

export function synthesisText(consensus: 'YES' | 'NO', falsifiers: readonly string[], marker = 'synthesis'): string {
  const bullets = falsifiers.map((item) => `- ${item}`).join('\n');
  return `${marker}\n\n## Falsifiers\n${bullets}\n\nCONSENSUS: ${consensus}\n`;
}
