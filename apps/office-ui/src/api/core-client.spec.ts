import { afterEach, describe, expect, it, vi } from 'vitest';
import { getHealth } from './core-client.js';
import { CoreApiError, coreErrorFromBody } from './core-error.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('core client errors', () => {
  it('maps 400, 404, 409, and 422 bodies to CoreApiError', () => {
    expect(coreErrorFromBody(400, JSON.stringify({ message: 'bad' }))).toMatchObject({ status: 400, message: 'bad' });
    expect(coreErrorFromBody(404, JSON.stringify({ message: 'missing' })).status).toBe(404);
    expect(coreErrorFromBody(409, JSON.stringify({ message: ['one', 'two'] })).message).toBe('one two');
    expect(coreErrorFromBody(422, JSON.stringify({ message: 'protocol' }))).toBeInstanceOf(CoreApiError);
  });

  it('throws CoreApiError when the Control Plane rejects a call', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ message: 'missing session' }), { status: 404 }));
    await expect(getHealth()).rejects.toBeInstanceOf(CoreApiError);
  });

  it('keeps an HTML error body, a non-JSON success, an empty body, and an offline fetch', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html>bad gateway</html>', { status: 502 }));
    await expect(getHealth()).rejects.toMatchObject({ status: 502, message: '<html>bad gateway</html>' });
    vi.stubGlobal('fetch', async () => new Response('<html>ok</html>', { status: 200 }));
    await expect(getHealth()).rejects.toMatchObject({ status: 200, message: 'Control Plane returned unreadable JSON.' });
    vi.stubGlobal('fetch', async () => new Response('   ', { status: 200 }));
    await expect(getHealth()).rejects.toMatchObject({ status: 200, message: 'Control Plane returned an empty body.' });
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(getHealth()).rejects.toMatchObject({ status: 0, message: 'Control Plane is unreachable.' });
  });
});
