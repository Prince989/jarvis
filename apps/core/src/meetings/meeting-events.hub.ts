import { Injectable } from '@nestjs/common';
import type { MeetingStreamEvent } from '@jarvis/shared';
import { Observable, Subject, map } from 'rxjs';

const MAX_SESSION_LOGS = 100;

export interface MeetingSseFrame {
  readonly id: string;
  readonly event: MeetingStreamEvent;
}

@Injectable()
export class MeetingEventsHub {
  private readonly logs = new Map<string, MeetingStreamEvent[]>();
  private readonly subjects = new Map<string, Subject<MeetingStreamEvent>>();
  private readonly finalizedOrder: string[] = [];

  publish(event: MeetingStreamEvent): void {
    if (this.isFinalized(event.sessionId)) return;
    const log = this.logs.get(event.sessionId) ?? [];
    log.push(event);
    this.logs.set(event.sessionId, log);
    const subject = this.subjectFor(event.sessionId);
    subject.next(event);
    if (event.kind === 'finalized') {
      subject.complete();
      this.subjects.delete(event.sessionId);
      this.rememberFinalized(event.sessionId);
    }
    this.evictFinalizedLogs();
  }

  hasLiveSubject(sessionId: string): boolean {
    return this.subjects.has(sessionId);
  }

  stream(sessionId: string, finalizedHint = false): Observable<MeetingStreamEvent> {
    return new Observable<MeetingStreamEvent>((subscriber) => {
      if (finalizedHint || this.isFinalized(sessionId)) {
        for (const event of this.past(sessionId)) subscriber.next(event);
        subscriber.complete();
        return;
      }
      const subject = this.subjectFor(sessionId);
      const queued: MeetingStreamEvent[] = [];
      let replaying = true;
      const live = subject.subscribe({
        next: (event) => {
          if (replaying) queued.push(event);
          else subscriber.next(event);
        },
        error: (error: unknown) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
      const past = this.past(sessionId);
      const seen = new Set<MeetingStreamEvent>(past);
      for (const event of past) subscriber.next(event);
      replaying = false;
      for (const event of queued) {
        if (!seen.has(event)) subscriber.next(event);
      }
      return () => live.unsubscribe();
    });
  }

  frames(sessionId: string, finalizedHint = false): Observable<MeetingSseFrame> {
    return this.stream(sessionId, finalizedHint).pipe(map((event) => ({ id: this.frameId(sessionId, event), event })));
  }

  private frameId(sessionId: string, event: MeetingStreamEvent): string {
    const index = (this.logs.get(sessionId) ?? []).indexOf(event);
    return String(index < 0 ? 0 : index);
  }

  private past(sessionId: string): readonly MeetingStreamEvent[] {
    return [...(this.logs.get(sessionId) ?? [])];
  }

  private isFinalized(sessionId: string): boolean {
    const log = this.logs.get(sessionId);
    const last = log === undefined ? undefined : log[log.length - 1];
    return last !== undefined && last.kind === 'finalized';
  }

  private subjectFor(sessionId: string): Subject<MeetingStreamEvent> {
    const existing = this.subjects.get(sessionId);
    if (existing !== undefined) return existing;
    const created = new Subject<MeetingStreamEvent>();
    this.subjects.set(sessionId, created);
    return created;
  }

  private rememberFinalized(sessionId: string): void {
    const index = this.finalizedOrder.indexOf(sessionId);
    if (index >= 0) this.finalizedOrder.splice(index, 1);
    this.finalizedOrder.push(sessionId);
  }

  private evictFinalizedLogs(): void {
    while (this.logs.size > MAX_SESSION_LOGS && this.finalizedOrder.length > 0) {
      const oldest = this.finalizedOrder.shift();
      if (oldest === undefined) return;
      this.logs.delete(oldest);
      const subject = this.subjects.get(oldest);
      subject?.complete();
      this.subjects.delete(oldest);
    }
  }
}
