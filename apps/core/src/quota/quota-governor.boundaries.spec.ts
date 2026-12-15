import { DEPARTMENT_IDS, type DepartmentId, type QuotaAction, type QuotaSnapshot } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { QuotaGovernorService } from './quota-governor.service.js';
import type { QuotaEvaluationInput } from './quota.policy.js';

const EVALUATED_AT = '2026-12-15T00:00:00.000Z';
const PERCENTS = [74, 75, 89, 90, 99, 100] as const;
const WINDOWS = ['5h', 'weekly'] as const;

const EXPECTED: Record<DepartmentId, Readonly<Record<number, QuotaAction>>> = {
  jarvis: { 74: 'allow', 75: 'allow', 89: 'allow', 90: 'throttle', 99: 'throttle', 100: 'trigger-fallback' },
  shiadata: {
    74: 'allow',
    75: 'allow',
    89: 'allow',
    90: 'pause-checkpoint',
    99: 'pause-checkpoint',
    100: 'pause-checkpoint',
  },
  'product-factory': {
    74: 'allow',
    75: 'throttle',
    89: 'throttle',
    90: 'pause-checkpoint',
    99: 'pause-checkpoint',
    100: 'trigger-fallback',
  },
};

describe('QuotaGovernorService boundaries', () => {
  const governor = new QuotaGovernorService();

  it('uses the worst window at each boundary', () => {
    for (const departmentId of DEPARTMENT_IDS) {
      for (const percent of PERCENTS) {
        for (const worstKind of WINDOWS) {
          const decision = governor.evaluate(inputFor(departmentId, worstKind, percent));
          expect(decision.action).toBe(expectedAction(departmentId, percent));
          expect(decision.evaluatedAt).toBe(EVALUATED_AT);
          if (percent >= 75 && percent < 90 && departmentId !== 'product-factory') {
            expect(decision.reason.startsWith('Soft warning:')).toBe(true);
          }
        }
      }
    }
  });
});

function inputFor(departmentId: DepartmentId, worstKind: '5h' | 'weekly', percent: number): QuotaEvaluationInput {
  const model = departmentId === 'shiadata' ? 'hydrogen-high' : 'argon';
  return {
    departmentId,
    requestedModel: model,
    evaluatedAt: EVALUATED_AT,
    snapshots: WINDOWS.map((windowKind) => snapshot(departmentId, windowKind, windowKind === worstKind ? percent : 0)),
  };
}

function snapshot(departmentId: DepartmentId, windowKind: '5h' | 'weekly', percent: number): QuotaSnapshot {
  return {
    departmentId,
    windowKind,
    limit: 100,
    used: percent,
    capturedAt: EVALUATED_AT,
    resetsAt: '2026-12-16T00:00:00.000Z',
  };
}

function expectedAction(departmentId: DepartmentId, percent: number): QuotaAction {
  const action = EXPECTED[departmentId][percent];
  if (action === undefined) {
    throw new Error(`Missing expected action for ${departmentId} at ${percent}%.`);
  }
  return action;
}
