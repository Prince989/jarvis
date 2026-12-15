import type { CouncilRunRequest, CouncilSeatConfig } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { CouncilValidationError } from './council.errors.js';
import { councilRequest, openCouncil, script, seat, snapshots, synthesisText } from './council.spec-support.js';

describe('CouncilService edge validation', () => {
  it('rejects non-integer maxRounds and defaults an omitted value to 2', async () => {
    const harness = await openCouncil();
    try {
      for (const maxRounds of [1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
        await expect(
          harness.service.run(councilRequest({ maxRounds }), () => snapshots('jarvis', 0)),
        ).rejects.toBeInstanceOf(CouncilValidationError);
      }
      harness.stub.enqueue(script('left'));
      harness.stub.enqueue(script('right'));
      harness.stub.enqueue(script(synthesisText('NO', ['not yet'])));
      harness.stub.enqueue(script('left-2'));
      harness.stub.enqueue(script('right-2'));
      harness.stub.enqueue(script(synthesisText('YES', ['done'])));
      const result = await harness.service.run(
        councilRequest({ seats: [seat('seat-a'), seat('seat-b')] }),
        () => snapshots('jarvis', 0),
      );
      expect(result.status).toBe('completed');
      expect(result.roundsCompleted).toBe(2);
    } finally {
      await harness.cleanup();
    }
  });

  it('rejects unsafe seats, short councils, null seats, and blank text', async () => {
    const harness = await openCouncil();
    try {
      const blanks: ReadonlyArray<Partial<CouncilRunRequest>> = [
        { seats: [seat('Seat-A'), seat('seat-a')] },
        { seats: [seat('only')] },
        { topic: '   ' },
        { problemStatement: '\t' },
        { evaluatedAt: '  ' },
        { seats: [{ ...seat('seat-a'), role: '   ' }, seat('seat-b')] },
        { seats: [seat('seat-a'), { ...seat('seat-b'), directive: '  ' }] },
      ];
      for (const override of blanks) {
        await expect(
          harness.service.run(councilRequest(override), () => snapshots('jarvis', 0)),
        ).rejects.toBeInstanceOf(CouncilValidationError);
      }
      const seats: unknown = [null, seat('seat-b')];
      // Forged seat: a null entry must not throw TypeError.
      await expect(
        harness.service.run(councilRequest({ seats: seats as CouncilRunRequest['seats'] }), () => snapshots('jarvis', 0)),
      ).rejects.toBeInstanceOf(CouncilValidationError);
      expect(harness.prompts).toEqual([]);
    } finally {
      await harness.cleanup();
    }
  });

  it('rejects a forged department and a free-tier model', async () => {
    const harness = await openCouncil();
    try {
      const departmentId: unknown = 'nope';
      // Forged department: ids outside DepartmentId must fail validation.
      await expect(
        harness.service.run(
          councilRequest({ departmentId: departmentId as CouncilRunRequest['departmentId'] }),
          () => snapshots('jarvis', 0),
        ),
      ).rejects.toBeInstanceOf(CouncilValidationError);
      const model: unknown = 'free-tier-hydrogen';
      // Forged model: free-tier-hydrogen is not an execution tier.
      const forged: CouncilSeatConfig = { ...seat('seat-a'), model: model as CouncilSeatConfig['model'] };
      await expect(
        harness.service.run(councilRequest({ seats: [forged, seat('seat-b')] }), () => snapshots('jarvis', 0)),
      ).rejects.toBeInstanceOf(CouncilValidationError);
    } finally {
      await harness.cleanup();
    }
  });
});
