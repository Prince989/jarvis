import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async () => {
  const actual = await vi.importActual<typeof import('node:fs')>('node:fs');
  return {
    ...actual,
    existsSync: () => false,
  };
});

import { readCoreEnv } from './env.js';

const outsideRepo = join(tmpdir(), 'jarvis-standalone-workspaces');

describe('readCoreEnv', () => {
  it('resolves an absolute WORKSPACES_DIR without a repo root', () => {
    expect(() => readCoreEnv({ WORKSPACES_DIR: 'relative/workspaces' })).toThrow(/Repo root not found/);
    expect(readCoreEnv({ WORKSPACES_DIR: outsideRepo }).workspacesDir).toBe(resolve(outsideRepo));
  });

  it('rejects non-decimal ports', () => {
    expect(() => readCoreEnv({ PORT: '0x10', WORKSPACES_DIR: outsideRepo })).toThrow(
      'Invalid PORT: 0x10',
    );
    expect(() => readCoreEnv({ PORT: '1e3', WORKSPACES_DIR: outsideRepo })).toThrow(
      'Invalid PORT: 1e3',
    );
  });

  it('defaults host to loopback', () => {
    const defaults = readCoreEnv({ WORKSPACES_DIR: outsideRepo });
    expect(defaults.host).toBe('127.0.0.1');
    expect(defaults.port).toBe(3000);
    expect(defaults.corsOrigins).toEqual(['http://127.0.0.1:5173', 'http://localhost:5173']);
    expect(readCoreEnv({ HOST: '0.0.0.0', WORKSPACES_DIR: outsideRepo }).host).toBe('0.0.0.0');
    expect(
      readCoreEnv({ CORS_ORIGIN: ' http://127.0.0.1:5173, http://localhost:5173 ', WORKSPACES_DIR: outsideRepo })
        .corsOrigins,
    ).toEqual(['http://127.0.0.1:5173', 'http://localhost:5173']);
    expect(() => readCoreEnv({ CORS_ORIGIN: ' , ', WORKSPACES_DIR: outsideRepo })).toThrow(
      'Invalid CORS_ORIGIN: empty list.',
    );
    expect(readCoreEnv({ WORKSPACES_DIR: outsideRepo }).executorMode).toBe('stub');
    expect(readCoreEnv({ AGY_EXECUTOR_MODE: 'sim', WORKSPACES_DIR: outsideRepo }).executorMode).toBe('sim');
    expect(() => readCoreEnv({ AGY_EXECUTOR_MODE: 'agy', WORKSPACES_DIR: outsideRepo })).toThrow(
      'Invalid AGY_EXECUTOR_MODE: agy. Expected stub or sim.',
    );
  });
});
