import { useEffect, useRef, useState } from 'react';
import type { MeetingStreamEvent } from '@jarvis/shared';
import { readCoreUrl } from './core-url.js';
import { parseMeetingStreamEvent } from './stream-event.js';
import { emptyStream, isStreamBoundary, reduceStream, withStreamNotice, type StreamState } from './stream-state.js';

const CLOSED_NOTICE = 'Live connection closed.';

export interface StreamSink {
  onEvent(id: string, event: MeetingStreamEvent): void;
  onNotice(notice: string): void;
}

export function useMeetingStream(sessionId: string | undefined, onBoundary: () => void): StreamState {
  const boundary = useRef(onBoundary);
  boundary.current = onBoundary;
  const [state, setState] = useState<StreamState>(emptyStream());
  useEffect(() => {
    if (sessionId === undefined || sessionId.trim() === '') {
      setState(emptyStream());
      return;
    }
    setState(emptyStream());
    return openMeetingStream(sessionId, {
      onEvent: (id, event) => {
        setState((current) => reduceStream(current, { id, event }));
        if (isStreamBoundary(event.kind)) boundary.current();
      },
      onNotice: (notice) => setState((current) => withStreamNotice(current, notice)),
    });
  }, [sessionId]);
  return state;
}

export function openMeetingStream(sessionId: string, sink: StreamSink): () => void {
  const source = new EventSource(`${readCoreUrl()}/meetings/${encodeURIComponent(sessionId)}/events`);
  let active = true;
  const close = (): void => {
    active = false;
    source.close();
  };
  source.onmessage = (message) => {
    if (!active) return;
    deliver(message.data, message.lastEventId, sink, close);
  };
  source.onerror = () => {
    if (!active) return;
    close();
    sink.onNotice(CLOSED_NOTICE);
  };
  return close;
}

function deliver(data: unknown, id: string, sink: StreamSink, close: () => void): void {
  if (typeof data !== 'string') return;
  const event = parseMeetingStreamEvent(data);
  if (event === undefined) return;
  sink.onEvent(id, event);
  if (event.kind === 'finalized') close();
}
