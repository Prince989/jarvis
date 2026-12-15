import { BadRequestException } from '@nestjs/common';
import type { MeetingStreamEvent } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { MeetingsController } from './meetings.controller.js';
import { meetingRequest, openMeeting, seat } from './meetings.spec-support.js';

describe('MeetingsController edges', () => {
  it('rejects empty bodies, a non-founder speaker, and an unsafe event path', async () => {
    const harness = await openMeeting();
    const controller = new MeetingsController(harness.service, harness.hub);
    try {
      const created = await controller.create(meetingRequest({ seats: [seat('seat-a')] }));
      expect(await capture(() => controller.create(null))).toBeInstanceOf(BadRequestException);
      expect(await capture(() => controller.create([]))).toBeInstanceOf(BadRequestException);
      expect(await capture(() => controller.turn(created.sessionId, null))).toBeInstanceOf(BadRequestException);
      const speaker = await capture(() =>
        controller.turn(created.sessionId, { speaker: 'jarvis', message: 'not the founder' }),
      );
      expect(speaker).toBeInstanceOf(BadRequestException);
      if (speaker instanceof BadRequestException) expect(speaker.getStatus()).toBe(400);
      const sse = await capture(() => controller.events('../evil'));
      expect(sse).toBeInstanceOf(BadRequestException);
      if (sse instanceof BadRequestException) {
        expect(sse.getStatus()).toBe(400);
        expect(JSON.stringify(sse.getResponse()).includes(harness.dir)).toBe(false);
      }
    } finally {
      await harness.cleanup();
    }
  });

  it('streams a live event and stops after unsubscribe', async () => {
    const harness = await openMeeting();
    const controller = new MeetingsController(harness.service, harness.hub);
    try {
      const created = await controller.create(meetingRequest({ seats: [seat('seat-a')] }));
      const events = await controller.events(created.sessionId);
      const seen: MeetingStreamEvent[] = [];
      const ids: string[] = [];
      const subscription = events.subscribe((message) => {
        if (isStreamEvent(message.data)) seen.push(message.data);
        if (typeof message.id === 'string') ids.push(message.id);
      });
      expect(seen.map((event) => event.kind)).toEqual(['session-created']);
      expect(ids).toEqual(['0']);
      harness.hub.publish({
        kind: 'error',
        sessionId: created.sessionId,
        timestamp: '2026-12-15T00:00:00.000Z',
        message: 'live',
      });
      expect(seen.map((event) => event.kind)).toEqual(['session-created', 'error']);
      expect(ids).toEqual(['0', '1']);
      subscription.unsubscribe();
      harness.hub.publish({
        kind: 'error',
        sessionId: created.sessionId,
        timestamp: '2026-12-15T00:00:00.000Z',
        message: 'after-disconnect',
      });
      expect(seen).toHaveLength(2);
    } finally {
      await harness.cleanup();
    }
  });
});

function isStreamEvent(value: unknown): value is MeetingStreamEvent {
  return typeof value === 'object' && value !== null && 'kind' in value && 'sessionId' in value;
}

async function capture(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
    return undefined;
  } catch (error: unknown) {
    return error;
  }
}
