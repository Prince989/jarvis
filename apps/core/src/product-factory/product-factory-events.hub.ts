import { Injectable } from '@nestjs/common';
import type { ProductFactoryStreamEvent } from '@jarvis/shared';
import { Observable, Subject, map } from 'rxjs';

const MAX_PROJECT_LOGS = 100;

export interface ProductFactorySseFrame {
  readonly id: string;
  readonly event: ProductFactoryStreamEvent;
}

export interface ProductFactoryPublisher {
  publish(event: ProductFactoryStreamEvent): void;
}

@Injectable()
export class ProductFactoryEventsHub implements ProductFactoryPublisher {
  private readonly logs = new Map<string, ProductFactoryStreamEvent[]>();
  private readonly subjects = new Map<string, Subject<ProductFactoryStreamEvent>>();
  private readonly terminalOrder: string[] = [];

  publish(event: ProductFactoryStreamEvent): void {
    if (this.isTerminal(event.projectId)) return;
    const log = this.logs.get(event.projectId) ?? [];
    log.push(event);
    this.logs.set(event.projectId, log);
    const subject = this.subjectFor(event.projectId);
    subject.next(event);
    if (isTerminalKind(event.kind)) {
      subject.complete();
      this.subjects.delete(event.projectId);
      this.rememberTerminal(event.projectId);
    }
    this.evictTerminalLogs();
  }

  hasLiveSubject(projectId: string): boolean {
    return this.subjects.has(projectId);
  }

  stream(projectId: string, terminalHint = false): Observable<ProductFactoryStreamEvent> {
    return new Observable<ProductFactoryStreamEvent>((subscriber) => {
      if (terminalHint || this.isTerminal(projectId)) {
        for (const event of this.past(projectId)) subscriber.next(event);
        subscriber.complete();
        return;
      }
      const subject = this.subjectFor(projectId);
      const queued: ProductFactoryStreamEvent[] = [];
      let replaying = true;
      const live = subject.subscribe({
        next: (event) => {
          if (replaying) queued.push(event);
          else subscriber.next(event);
        },
        error: (error: unknown) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
      const past = this.past(projectId);
      const seen = new Set<ProductFactoryStreamEvent>(past);
      for (const event of past) subscriber.next(event);
      replaying = false;
      for (const event of queued) {
        if (!seen.has(event)) subscriber.next(event);
      }
      return () => live.unsubscribe();
    });
  }

  frames(projectId: string, terminalHint = false): Observable<ProductFactorySseFrame> {
    return this.stream(projectId, terminalHint).pipe(
      map((event) => ({ id: this.frameId(projectId, event), event })),
    );
  }

  private frameId(projectId: string, event: ProductFactoryStreamEvent): string {
    const index = (this.logs.get(projectId) ?? []).indexOf(event);
    return String(index < 0 ? 0 : index);
  }

  private past(projectId: string): readonly ProductFactoryStreamEvent[] {
    return [...(this.logs.get(projectId) ?? [])];
  }

  private isTerminal(projectId: string): boolean {
    const log = this.logs.get(projectId);
    const last = log === undefined ? undefined : log[log.length - 1];
    return last !== undefined && isTerminalKind(last.kind);
  }

  private subjectFor(projectId: string): Subject<ProductFactoryStreamEvent> {
    const existing = this.subjects.get(projectId);
    if (existing !== undefined) return existing;
    const created = new Subject<ProductFactoryStreamEvent>();
    this.subjects.set(projectId, created);
    return created;
  }

  private rememberTerminal(projectId: string): void {
    const index = this.terminalOrder.indexOf(projectId);
    if (index >= 0) this.terminalOrder.splice(index, 1);
    this.terminalOrder.push(projectId);
  }

  private evictTerminalLogs(): void {
    while (this.logs.size > MAX_PROJECT_LOGS && this.terminalOrder.length > 0) {
      const oldest = this.terminalOrder.shift();
      if (oldest === undefined) return;
      this.logs.delete(oldest);
      const subject = this.subjects.get(oldest);
      subject?.complete();
      this.subjects.delete(oldest);
    }
  }
}

function isTerminalKind(kind: ProductFactoryStreamEvent['kind']): boolean {
  return kind === 'released' || kind === 'escalated-blocked' || kind === 'aborted' || kind === 'quota-paused';
}
