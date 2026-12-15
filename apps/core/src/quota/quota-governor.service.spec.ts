import { SHIADATA_POLICY, type DepartmentId, type ModelTier, type QuotaSnapshot } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { QuotaSnapshotError, ShiadataPolicyViolationError } from './quota.errors.js';
import { QuotaGovernorService } from './quota-governor.service.js';
import type { QuotaEvaluationInput } from './quota.policy.js';

const EVALUATED_AT = '2026-12-15T00:00:00.000Z';
const WINDOWS = ['5h', 'weekly'] as const;

describe('QuotaGovernorService', () => {
  const governor = new QuotaGovernorService();

  it('rejects shiadata downgrades before reading snapshots', () => {
    for (const requestedModel of ['argon', 'flash', 'free-tier-hydrogen'] as const) {
      expect(() =>
        governor.evaluate({
          departmentId: 'shiadata',
          requestedModel,
          snapshots: [],
          evaluatedAt: EVALUATED_AT,
        }),
      ).toThrow(ShiadataPolicyViolationError);
    }
  });

  it('pauses shiadata at 100% and does not trigger fallback', () => {
    for (const worstKind of WINDOWS) {
      const decision = governor.evaluate(inputFor('shiadata', worstKind, 100));
      expect(decision.action).toBe('pause-checkpoint');
      expect(decision.reason.includes(SHIADATA_POLICY.model)).toBe(true);
    }
  });

  it('triggers fallback for jarvis and product-factory at 100%', () => {
    expect(governor.evaluate(inputFor('jarvis', '5h', 100)).action).toBe('trigger-fallback');
    expect(governor.evaluate(inputFor('jarvis', 'weekly', 100)).action).toBe('trigger-fallback');
    expect(governor.evaluate(inputFor('product-factory', '5h', 100)).action).toBe('trigger-fallback');
    expect(governor.evaluate(inputFor('product-factory', 'weekly', 100)).action).toBe('trigger-fallback');
  });

  it('rejects forged departments and non-execution models', () => {
    expect(() => governor.evaluate(forged('SHIADATA', 'argon'))).toThrow(/Invalid department: SHIADATA/);
    expect(() => governor.evaluate(forged('unknown', 'argon'))).toThrow(/Invalid department: unknown/);
    expect(() => governor.evaluate(forged('jarvis', 'free-tier-hydrogen'))).toThrow(
      /Invalid execution model: free-tier-hydrogen/,
    );
    expect(() => governor.evaluate(forged('product-factory', 'bogus'))).toThrow(
      /Invalid execution model: bogus/,
    );
  });

  it('treats used above limit as exhaustion without rounding a soft warning up', () => {
    expect(governor.evaluate(inputFor('shiadata', 'weekly', 105)).action).toBe('pause-checkpoint');
    const soft = governor.evaluate(inputFor('jarvis', '5h', 89.996));
    expect(soft.action).toBe('allow');
    expect(soft.reason.includes('89.99%')).toBe(true);
    expect(soft.reason.includes('90.00%')).toBe(false);
  });

  it('rejects a non-string timestamp and an infinite used amount', () => {
    const capturedAt: unknown = 12;
    // Forged timestamp: capturedAt must be a non-empty string.
    const broken = { ...snapshot('jarvis', '5h', 10), capturedAt: capturedAt as string };
    expect(() =>
      governor.evaluate({
        departmentId: 'jarvis',
        requestedModel: 'argon',
        evaluatedAt: EVALUATED_AT,
        snapshots: [broken, snapshot('jarvis', 'weekly', 0)],
      }),
    ).toThrow(QuotaSnapshotError);
    expect(() =>
      governor.evaluate({
        departmentId: 'jarvis',
        requestedModel: 'argon',
        evaluatedAt: EVALUATED_AT,
        snapshots: [snapshot('jarvis', '5h', Number.POSITIVE_INFINITY), snapshot('jarvis', 'weekly', 0)],
      }),
    ).toThrow(/invalid used amount/);
  });

  it('rejects invalid snapshot inputs', () => {
    const governorInput = (snapshots: readonly QuotaSnapshot[], evaluatedAt = EVALUATED_AT): QuotaEvaluationInput => ({
      departmentId: 'jarvis',
      requestedModel: 'argon',
      snapshots,
      evaluatedAt,
    });
    expect(() => governor.evaluate(governorInput([]))).toThrow(QuotaSnapshotError);
    expect(() => governor.evaluate(governorInput([snapshot('jarvis', '5h', Number.NaN), snapshot('jarvis', 'weekly', 0)]))).toThrow(
      /invalid used amount/,
    );
    expect(() => governor.evaluate(governorInput([snapshot('jarvis', '5h', -1), snapshot('jarvis', 'weekly', 0)]))).toThrow(
      /invalid used amount/,
    );
    expect(() => governor.evaluate(governorInput([snapshot('jarvis', '5h', 10, 0), snapshot('jarvis', 'weekly', 0)]))).toThrow(
      /invalid limit/,
    );
    expect(() => governor.evaluate(governorInput([snapshot('jarvis', '5h', 10, -5), snapshot('jarvis', 'weekly', 0)]))).toThrow(
      /invalid limit/,
    );
    expect(() =>
      governor.evaluate(governorInput([snapshot('jarvis', '5h', 10, Number.POSITIVE_INFINITY), snapshot('jarvis', 'weekly', 0)])),
    ).toThrow(/invalid limit/);
    expect(() => governor.evaluate(governorInput([snapshot('product-factory', '5h', 10), snapshot('product-factory', 'weekly', 0)]))).toThrow(
      /does not match/,
    );
    expect(() =>
      governor.evaluate(governorInput([snapshot('jarvis', '5h', 10), snapshot('jarvis', '5h', 20), snapshot('jarvis', 'weekly', 0)])),
    ).toThrow(/Duplicate quota window/);
    expect(() => governor.evaluate(governorInput([snapshot('jarvis', 'weekly', 10)]))).toThrow(/both 5h and weekly/);
    expect(() => governor.evaluate(governorInput([snapshot('jarvis', '5h', 10)]))).toThrow(/both 5h and weekly/);
    const missingSnapshot: unknown = null;
    // Forged snapshot: a null entry must not throw TypeError.
    expect(() =>
      governor.evaluate(governorInput([snapshot('jarvis', '5h', 10), missingSnapshot as QuotaSnapshot])),
    ).toThrow(QuotaSnapshotError);
    expect(() => governor.evaluate(governorInput([blankTimestamps(), snapshot('jarvis', 'weekly', 0)]))).toThrow(
      /missing timestamps/,
    );
    expect(() => governor.evaluate(governorInput([snapshot('jarvis', '5h', 10), snapshot('jarvis', 'weekly', 0)], '  '))).toThrow(
      /evaluatedAt is empty/,
    );
    const windowKind: unknown = 'daily';
    // Forged window: governor must reject kinds outside 5h | weekly.
    const forged = snapshot('jarvis', windowKind as QuotaSnapshot['windowKind'], 10);
    expect(() => governor.evaluate(governorInput([forged, snapshot('jarvis', 'weekly', 0)]))).toThrow(/Invalid quota window/);
  });
});

function inputFor(departmentId: DepartmentId, worstKind: '5h' | 'weekly', percent: number): QuotaEvaluationInput {
  return {
    departmentId,
    requestedModel: modelFor(departmentId),
    evaluatedAt: EVALUATED_AT,
    snapshots: WINDOWS.map((windowKind) =>
      snapshot(departmentId, windowKind, windowKind === worstKind ? percent : 0),
    ),
  };
}

function snapshot(
  departmentId: DepartmentId,
  windowKind: QuotaSnapshot['windowKind'],
  percent: number,
  limit = 100,
): QuotaSnapshot {
  return {
    departmentId,
    windowKind,
    limit,
    used: percent,
    capturedAt: EVALUATED_AT,
    resetsAt: '2026-12-16T00:00:00.000Z',
  };
}

function blankTimestamps(): QuotaSnapshot {
  return { ...snapshot('jarvis', '5h', 10), capturedAt: ' ', resetsAt: '' };
}

function modelFor(departmentId: DepartmentId): ModelTier {
  return departmentId === 'shiadata' ? SHIADATA_POLICY.model : 'argon';
}

function forged(departmentId: unknown, requestedModel: unknown): QuotaEvaluationInput {
  // Forged department: evaluate must reject ids outside DepartmentId.
  const department = departmentId as QuotaEvaluationInput['departmentId'];
  // Forged model: evaluate must reject models outside ExecutionModelTier.
  const model = requestedModel as QuotaEvaluationInput['requestedModel'];
  return {
    departmentId: department,
    requestedModel: model,
    snapshots: [],
    evaluatedAt: EVALUATED_AT,
  };
}
