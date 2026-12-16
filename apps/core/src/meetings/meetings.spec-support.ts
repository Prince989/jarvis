import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  BLOCKING_ALERT_CHANNELS,
  type AgyExecutor,
  type AgyRunRequest,
  type AgyStreamEvent,
  type CreateMeetingRequest,
  type DepartmentId,
  type ExecutionModelTier,
  type MeetingSeatConfig,
  type QuotaSnapshot,
} from '@jarvis/shared';
import { AlertDispatcherService } from '../alerts/alert-dispatcher.service.js';
import {
  InMemoryAlertChannelAdapter,
  InMemoryEmergencyFallbackNotifier,
} from '../alerts/in-memory-alert.adapter.js';
import { StubAgyExecutor } from '../executor/stub-agy.executor.js';
import { QuotaGovernorService } from '../quota/quota-governor.service.js';
import { MeetingEventsHub } from './meeting-events.hub.js';
import { MeetingDiskStore } from './meeting-disk.store.js';
import { healthyQuotaSnapshots, type QuotaSnapshotProvider } from '../quota/quota.tokens.js';
import { MeetingsService } from './meetings.service.js';

export const EVALUATED_AT = '2026-12-15T00:00:00.000Z';

export interface MeetingHarness {
  readonly dir: string;
  readonly service: MeetingsService;
  readonly hub: MeetingEventsHub;
  readonly stub: StubAgyExecutor;
  readonly prompts: readonly string[];
  readonly taskRefs: readonly string[];
  readonly fallback: InMemoryEmergencyFallbackNotifier;
  readonly adapters: readonly InMemoryAlertChannelAdapter[];
  cleanup(): Promise<void>;
}

export async function openMeeting(
  store?: (dir: string) => MeetingDiskStore,
  stream?: (request: AgyRunRequest) => AsyncIterable<AgyStreamEvent>,
  snapshots?: QuotaSnapshotProvider,
  buildAlerts?: (
    adapters: readonly InMemoryAlertChannelAdapter[],
    fallback: InMemoryEmergencyFallbackNotifier,
  ) => AlertDispatcherService,
): Promise<MeetingHarness> {
  const dir = await mkdtemp(join(tmpdir(), 'jarvis-meeting-'));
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
  const hub = new MeetingEventsHub();
  const service = new MeetingsService(
    executor,
    new QuotaGovernorService(),
    buildAlerts === undefined ? new AlertDispatcherService(adapters, fallback) : buildAlerts(adapters, fallback),
    store === undefined ? new MeetingDiskStore(dir) : store(dir),
    hub,
    snapshots ?? (() => healthyQuotaSnapshots(EVALUATED_AT)),
  );
  return {
    dir,
    service,
    hub,
    stub,
    prompts,
    taskRefs,
    fallback,
    adapters,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}

export function seat(
  seatId: string,
  departmentId: DepartmentId = 'jarvis',
  model?: ExecutionModelTier,
): MeetingSeatConfig {
  const resolved = model ?? (departmentId === 'shiadata' ? 'hydrogen-high' : 'argon');
  return { seatId, role: `role-${seatId}`, departmentId, model: resolved, directive: `directive-${seatId}` };
}

export function meetingRequest(overrides: Partial<CreateMeetingRequest> = {}): CreateMeetingRequest {
  const departmentId = overrides.departmentId ?? 'jarvis';
  const base: CreateMeetingRequest = {
    sessionId: 'meet1',
    mode: 'founder-interactive',
    departmentId,
    convener: { kind: 'founder', label: 'Founder', departmentId },
    trigger: 'founder-request',
    triggerReason: 'Founder opened the meeting.',
    topic: 'Choose a queue',
    chair: {
      role: 'Chair',
      departmentId: 'jarvis',
      model: departmentId === 'shiadata' ? 'hydrogen-high' : 'argon',
    },
    seats: [seat('seat-a', departmentId), seat('seat-b', departmentId)],
    createdAt: EVALUATED_AT,
  };
  return { ...base, ...overrides };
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

export function chairText(input: {
  readonly falsifiers: readonly string[];
  readonly questions?: readonly string[];
  readonly briefings?: readonly string[];
  readonly escalations?: readonly string[];
  readonly consensus?: 'YES' | 'NO';
  readonly marker?: string;
}): string {
  const lines = [
    input.marker ?? 'chair',
    '',
    `CONSENSUS: ${input.consensus ?? 'NO'}`,
    '',
    '## Falsifiers',
    ...input.falsifiers.map((item) => `- ${item}`),
  ];
  if (input.briefings !== undefined) {
    lines.push('', '## Team Briefings', ...input.briefings.map((item) => `- ${item}`));
  }
  if (input.questions !== undefined) {
    lines.push('', '## Questions for Founder', ...input.questions.map((item) => `- ${item}`));
  }
  if (input.escalations !== undefined) {
    lines.push('', '## Blocking Escalations', ...input.escalations.map((item) => `- ${item}`));
  }
  return lines.join('\n');
}
