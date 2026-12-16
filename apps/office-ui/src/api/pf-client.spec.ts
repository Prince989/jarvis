import { afterEach, describe, expect, it, vi } from 'vitest';
import { CoreApiError } from './core-error.js';
import { getProductArtifact, getProductRun } from './pf-client.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('product factory client', () => {
  it('encodes the artifact path and rejects a malformed run', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(String(url));
      if (String(url).includes('/artifact?')) {
        return json({ projectId: 'queue', artifactPath: 'a b/PRD.md', content: 'Brief' });
      }
      return json({ projectId: 1 });
    });
    const view = await getProductArtifact('queue', 'a b/PRD.md');
    expect(view.content).toBe('Brief');
    expect(urls[0]).toContain(`/artifact?path=${encodeURIComponent('a b/PRD.md')}`);
    await expect(getProductRun('queue')).rejects.toBeInstanceOf(CoreApiError);
    vi.stubGlobal('fetch', async () => new Response('not-json', { status: 200 }));
    await expect(getProductArtifact('queue', 'PRD.md')).rejects.toBeInstanceOf(CoreApiError);
  });
});

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}
