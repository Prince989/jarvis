import { ConflictException, NotFoundException, UnprocessableEntityException, BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { MeetingsController } from './meetings.controller.js';
import { chairText, meetingRequest, openMeeting, script, seat } from './meetings.spec-support.js';

describe('MeetingsController', () => {
  it('maps validation, missing sessions, conflicts, and protocol failures', async () => {
    const harness = await openMeeting();
    const controller = new MeetingsController(harness.service, harness.hub);
    try {
      const created = await controller.create(
        meetingRequest({ seats: [seat('seat-a'), seat('seat-b')] }),
      );
      expect(created.status).toBe('open');
      expect(await controller.list()).toHaveLength(1);
      const missing = await capture(() => controller.read('missing'));
      expect(missing).toBeInstanceOf(NotFoundException);
      if (missing instanceof NotFoundException) {
        expect(missing.getStatus()).toBe(404);
        expect(JSON.stringify(missing.getResponse()).includes(harness.dir)).toBe(false);
      }
      const invalid = await capture(() => controller.create({}));
      expect(invalid).toBeInstanceOf(BadRequestException);
      if (invalid instanceof BadRequestException) expect(invalid.getStatus()).toBe(400);
      const early = await capture(() => controller.finalize(created.sessionId));
      expect(early).toBeInstanceOf(ConflictException);
      if (early instanceof ConflictException) expect(early.getStatus()).toBe(409);
      const sse = await capture(() => controller.events('missing'));
      expect(sse).toBeInstanceOf(NotFoundException);
      harness.stub.enqueue(script('seat-a'));
      harness.stub.enqueue(script('seat-b'));
      harness.stub.enqueue(script('no falsifiers here'));
      const protocol = await capture(() =>
        controller.turn(created.sessionId, { speaker: 'founder', message: 'go' }),
      );
      expect(protocol).toBeInstanceOf(UnprocessableEntityException);
      if (protocol instanceof UnprocessableEntityException) expect(protocol.getStatus()).toBe(422);
    } finally {
      await harness.cleanup();
    }
  });

  it('finalizes a completed meeting and rejects a second finalize', async () => {
    const harness = await openMeeting();
    const controller = new MeetingsController(harness.service, harness.hub);
    try {
      const created = await controller.create(meetingRequest());
      harness.stub.enqueue(script('seat-a'));
      harness.stub.enqueue(script('seat-b'));
      harness.stub.enqueue(script(chairText({ falsifiers: ['a falsifier'], questions: ['a question'] })));
      await controller.turn(created.sessionId, { speaker: 'founder', message: 'go' });
      const finalized = await controller.finalize(created.sessionId);
      expect(finalized.status).toBe('finalized');
      const again = await capture(() => controller.finalize(created.sessionId));
      expect(again).toBeInstanceOf(ConflictException);
    } finally {
      await harness.cleanup();
    }
  });

  it('maps autonomous run statuses', async () => {
    const harness = await openMeeting();
    const controller = new MeetingsController(harness.service, harness.hub);
    try {
      const missing = await capture(() => controller.run('missing', { agenda: 'go' }));
      expect(missing).toBeInstanceOf(NotFoundException);
      const invalid = await capture(() => controller.run('meet1', {}));
      expect(invalid).toBeInstanceOf(BadRequestException);
      const created = await controller.create(meetingRequest());
      const blocked = await capture(() => controller.run(created.sessionId, { agenda: 'no' }));
      expect(blocked).toBeInstanceOf(BadRequestException);
      harness.stub.enqueue(script('seat-a'));
      harness.stub.enqueue(script('seat-b'));
      harness.stub.enqueue(script('no falsifiers here'));
      const cross = await controller.create(meetingRequest({
        sessionId: 'cross1',
        mode: 'jarvis-cross-team',
        convener: { kind: 'jarvis', label: 'Jarvis', departmentId: 'jarvis' },
        trigger: 'issue-detected',
        triggerReason: 'Drift.',
        chair: { role: 'Chair', departmentId: 'jarvis', model: 'argon' },
        seats: [seat('seat-a', 'jarvis'), seat('seat-b', 'product-factory')],
      }));
      const protocol = await capture(() => controller.run(cross.sessionId, { agenda: 'Align.', maxRounds: 1 }));
      expect(protocol).toBeInstanceOf(UnprocessableEntityException);
      harness.stub.enqueue(script('seat-a'));
      harness.stub.enqueue(script('seat-b'));
      harness.stub.enqueue(script(chairText({
        consensus: 'YES',
        falsifiers: ['one'],
        briefings: ['brief the teams'],
      })));
      const done = await controller.run(cross.sessionId, { agenda: 'Align.', maxRounds: 1 });
      expect(done.status).toBe('finalized');
      const conflict = await capture(() => controller.run(cross.sessionId, { agenda: 'again' }));
      expect(conflict).toBeInstanceOf(ConflictException);
    } finally {
      await harness.cleanup();
    }
  });
});

async function capture(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
    return undefined;
  } catch (error: unknown) {
    return error;
  }
}
