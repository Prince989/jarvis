import {
  BLOCKING_ALERT_CHANNELS,
  DEPARTMENT_IDS,
  EXECUTION_MODEL_TIERS,
  SHIADATA_POLICY,
} from '@jarvis/shared';
import { describe, expect, it } from 'vitest';

describe('frozen shared contracts', () => {
  it('rejects mutation of the shiadata policy', () => {
    expectImmutable(SHIADATA_POLICY, () => {
      // Strict assignment must throw because the policy object is frozen.
      (SHIADATA_POLICY as { model: string }).model = 'flash';
    });
    expect(SHIADATA_POLICY.model).toBe('hydrogen-high');
  });

  it('rejects mutation of the frozen id and channel lists', () => {
    expectImmutable(DEPARTMENT_IDS, () => {
      // Strict assignment must throw because the department list is frozen.
      (DEPARTMENT_IDS as string[])[0] = 'other';
    });
    expectImmutable(BLOCKING_ALERT_CHANNELS, () => {
      // Strict assignment must throw because the channel list is frozen.
      const channels = BLOCKING_ALERT_CHANNELS as unknown as string[];
      channels[0] = 'other';
    });
    expectImmutable(EXECUTION_MODEL_TIERS, () => {
      // Strict assignment must throw because the execution tier list is frozen.
      const tiers = EXECUTION_MODEL_TIERS as unknown as string[];
      tiers[0] = 'flash';
    });
  });
});

function expectImmutable(value: object, mutate: () => void): void {
  expect(Object.isFrozen(value)).toBe(true);
  expect(mutate).toThrow(TypeError);
}
