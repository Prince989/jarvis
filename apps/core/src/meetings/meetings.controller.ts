import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Sse,
  UnprocessableEntityException,
  type MessageEvent,
} from '@nestjs/common';
import type { MeetingSessionView } from '@jarvis/shared';
import { Observable, map } from 'rxjs';
import { ShiadataPolicyViolationError } from '../quota/quota.errors.js';
import { MeetingEventsHub } from './meeting-events.hub.js';
import {
  MeetingConflictError,
  MeetingNotFoundError,
  MeetingProtocolError,
  MeetingValidationError,
} from './meeting.errors.js';
import { MeetingsService } from './meetings.service.js';
import { validateAutonomousRun, validateCreateMeeting, validateMeetingTurn } from './meeting.validate.js';

@Controller('meetings')
export class MeetingsController {
  constructor(
    private readonly meetings: MeetingsService,
    private readonly hub: MeetingEventsHub,
  ) {}

  @Post()
  @HttpCode(201)
  create(@Body() body: unknown): Promise<MeetingSessionView> {
    return this.settle(this.createBody(body));
  }

  @Get()
  list(): Promise<readonly MeetingSessionView[]> {
    return this.settle(this.meetings.listSessions());
  }

  @Sse(':sessionId/events')
  events(@Param('sessionId') sessionId: string): Promise<Observable<MessageEvent>> {
    return this.openEvents(sessionId);
  }

  @Get(':sessionId')
  read(@Param('sessionId') sessionId: string): Promise<MeetingSessionView> {
    return this.settle(this.meetings.getSession(sessionId));
  }

  @Post(':sessionId/turns')
  turn(@Param('sessionId') sessionId: string, @Body() body: unknown): Promise<MeetingSessionView> {
    return this.settle(this.turnBody(sessionId, body));
  }

  @Post(':sessionId/finalize')
  finalize(@Param('sessionId') sessionId: string): Promise<MeetingSessionView> {
    return this.settle(this.meetings.finalizeSession(sessionId));
  }

  @Post(':sessionId/run-autonomous')
  run(@Param('sessionId') sessionId: string, @Body() body: unknown): Promise<MeetingSessionView> {
    return this.settle(this.runBody(sessionId, body));
  }

  private async createBody(body: unknown): Promise<MeetingSessionView> {
    return this.meetings.createSession(validateCreateMeeting(body));
  }

  private async turnBody(sessionId: string, body: unknown): Promise<MeetingSessionView> {
    return this.meetings.postTurn(sessionId, validateMeetingTurn(body));
  }

  private async runBody(sessionId: string, body: unknown): Promise<MeetingSessionView> {
    return this.meetings.runAutonomous(sessionId, validateAutonomousRun(body));
  }

  private async openEvents(sessionId: string): Promise<Observable<MessageEvent>> {
    const session = await this.settle(this.meetings.getSession(sessionId));
    return this.hub.frames(sessionId, session.status === 'finalized').pipe(
      map((frame) => ({ data: frame.event, id: frame.id })),
    );
  }

  private async settle<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error: unknown) {
      throw httpError(error);
    }
  }
}

function httpError(error: unknown): Error {
  if (error instanceof MeetingValidationError || error instanceof ShiadataPolicyViolationError) {
    return new BadRequestException(error.message);
  }
  if (error instanceof MeetingNotFoundError) {
    return new NotFoundException(error.message);
  }
  if (error instanceof MeetingConflictError) {
    return new ConflictException(error.message);
  }
  if (error instanceof MeetingProtocolError) {
    return new UnprocessableEntityException(error.message);
  }
  return error instanceof Error ? error : new Error('Meeting request failed.');
}
