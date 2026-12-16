import { useEffect, useRef, useState } from 'react';
import type { ProductFactoryStreamEvent } from '@jarvis/shared';
import { readCoreUrl } from './core-url.js';
import { parseProductStreamEvent } from './pf-stream-event.js';
import {
  emptyProductStream,
  isProductBoundary,
  isProductTerminalEvent,
  reduceProductStream,
  type ProductStreamState,
} from './pf-stream-state.js';

const CLOSED_NOTICE = 'Live connection closed.';

export interface ProductStreamSink {
  onEvent(id: string, event: ProductFactoryStreamEvent): void;
  onNotice(notice: string): void;
}

export function useProductFactoryStream(projectId: string | undefined, onBoundary: () => void): ProductStreamState {
  const boundary = useRef(onBoundary);
  const generation = useRef(0);
  boundary.current = onBoundary;
  const [state, setState] = useState<ProductStreamState>(emptyProductStream());
  useEffect(() => {
    const current = generation.current + 1;
    generation.current = current;
    setState(emptyProductStream());
    if (projectId === undefined || projectId.trim() === '') return;
    return openProductStream(projectId, {
      onEvent: (id, event) => {
        if (generation.current !== current) return;
        setState((prev) => reduceProductStream(prev, { id, event }));
        if (isProductBoundary(event.kind)) boundary.current();
      },
      onNotice: () => {
        if (generation.current !== current) return;
        setState((prev) => ({ ...prev, statusNote: 'closed' }));
      },
    });
  }, [projectId]);
  return state;
}

export function openProductStream(projectId: string, sink: ProductStreamSink): () => void {
  const source = new EventSource(`${readCoreUrl()}/product-factory/runs/${encodeURIComponent(projectId)}/events`);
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

function deliver(data: unknown, id: string, sink: ProductStreamSink, close: () => void): void {
  if (typeof data !== 'string') return;
  const event = parseProductStreamEvent(data);
  if (event === undefined) return;
  sink.onEvent(id, event);
  if (isProductTerminalEvent(event.kind)) close();
}
