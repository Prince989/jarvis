import { isProductFactoryStage, type ProductFactoryStreamEvent } from '@jarvis/shared';
import { isRecord } from './read-fields.js';

export function parseProductStreamEvent(raw: string): ProductFactoryStreamEvent | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed) || typeof parsed.kind !== 'string') return undefined;
  if (typeof parsed.projectId !== 'string' || typeof parsed.timestamp !== 'string') return undefined;
  const base = { projectId: parsed.projectId, timestamp: parsed.timestamp };
  return eventFrom(parsed.kind, base, parsed);
}

function eventFrom(
  kind: string,
  base: { readonly projectId: string; readonly timestamp: string },
  record: Record<string, unknown>,
): ProductFactoryStreamEvent | undefined {
  if (kind === 'run-created' || kind === 'quota-paused' || kind === 'escalated-blocked' || kind === 'aborted' || kind === 'released') {
    return { ...base, kind };
  }
  if (kind === 'error') return typeof record.message === 'string' ? { ...base, kind, message: record.message } : undefined;
  if (kind === 'qa-cycle-completed') {
    if ((record.verdict !== 'PASS' && record.verdict !== 'FAIL') || typeof record.cycle !== 'number') return undefined;
    return { ...base, kind, cycle: record.cycle, verdict: record.verdict };
  }
  if (!isProductFactoryStage(record.stage) || typeof record.cycle !== 'number') return undefined;
  if (kind === 'stage-started' || kind === 'stage-completed') {
    return { ...base, kind, stage: record.stage, cycle: record.cycle };
  }
  if (kind === 'stage-delta' && typeof record.delta === 'string') {
    return { ...base, kind, stage: record.stage, cycle: record.cycle, delta: record.delta };
  }
  return undefined;
}
