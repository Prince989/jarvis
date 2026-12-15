import type { DepartmentId, ModelTier } from './departments.js';

export interface AgyRunRequest {
  readonly departmentId: DepartmentId;
  readonly model: ModelTier;
  readonly taskRef: string;
  readonly prompt: string;
  readonly signal?: AbortSignal;
}

export type AgyStreamEvent =
  | { readonly kind: 'data'; readonly data: string }
  | { readonly kind: 'end'; readonly exitCode: number }
  | { readonly kind: 'error'; readonly message: string };

export interface AgyExecutor {
  run(request: AgyRunRequest): AsyncIterable<AgyStreamEvent>;
}
