import type { CreateProductRunRequest, ExecuteProductRunRequest, ProductArtifactView, ProductRunState } from '@jarvis/shared';
import { requestJson } from './core-client.js';
import { readProductArtifact, readProductRun, readProductRuns } from './pf-read.js';

export async function listProductRuns(): Promise<readonly ProductRunState[]> {
  return readProductRuns(await requestJson('GET', '/product-factory/runs'));
}

export async function getProductRun(projectId: string): Promise<ProductRunState> {
  return readProductRun(await requestJson('GET', runPath(projectId)));
}

export async function createProductRun(body: CreateProductRunRequest): Promise<ProductRunState> {
  return readProductRun(await requestJson('POST', '/product-factory/runs', body));
}

export async function executeProductRun(projectId: string, body: ExecuteProductRunRequest = {}): Promise<ProductRunState> {
  return readProductRun(await requestJson('POST', `${runPath(projectId)}/execute`, body));
}

export async function getProductArtifact(
  projectId: string,
  artifactPath: string,
  signal?: AbortSignal,
): Promise<ProductArtifactView> {
  const path = `${runPath(projectId)}/artifact?path=${encodeURIComponent(artifactPath)}`;
  return readProductArtifact(await requestJson('GET', path, undefined, signal));
}

function runPath(projectId: string): string {
  return `/product-factory/runs/${encodeURIComponent(projectId)}`;
}
