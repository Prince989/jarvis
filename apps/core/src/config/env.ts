import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_PORT = 3000;
const DEFAULT_HOST = '127.0.0.1';
const PORT_PATTERN = /^\d+$/;

export type ExecutorMode = 'stub' | 'sim';

export interface CoreEnv {
  port: number;
  host: string;
  workspacesDir: string;
  readonly corsOrigins: readonly string[];
  executorMode: ExecutorMode;
}

export function readCoreEnv(env: NodeJS.ProcessEnv = process.env): CoreEnv {
  return {
    port: readPort(env.PORT),
    host: readHost(env.HOST),
    workspacesDir: readWorkspacesDir(env.WORKSPACES_DIR),
    corsOrigins: readCorsOrigins(env.CORS_ORIGIN),
    executorMode: readExecutorMode(env.AGY_EXECUTOR_MODE),
  };
}

function readExecutorMode(raw: string | undefined): ExecutorMode {
  if (raw === undefined || raw.trim() === '' || raw.trim() === 'stub') return 'stub';
  if (raw.trim() === 'sim') return 'sim';
  throw new Error(`Invalid AGY_EXECUTOR_MODE: ${raw.trim()}. Expected stub or sim.`);
}

function readPort(raw: string | undefined): number {
  const text = raw === undefined || raw.trim() === '' ? String(DEFAULT_PORT) : raw.trim();
  if (!PORT_PATTERN.test(text)) {
    throw new Error(`Invalid PORT: ${text}`);
  }
  const port = Number(text);
  if (port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${text}`);
  }
  return port;
}

function readCorsOrigins(raw: string | undefined): readonly string[] {
  if (raw === undefined || raw.trim() === '') {
    return ['http://127.0.0.1:5173', 'http://localhost:5173'];
  }
  const origins = raw.split(',').map((item) => item.trim()).filter((item) => item !== '');
  if (origins.length === 0) {
    throw new Error('Invalid CORS_ORIGIN: empty list.');
  }
  return origins;
}

function readHost(raw: string | undefined): string {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_HOST;
  }
  return raw.trim();
}

function readWorkspacesDir(raw: string | undefined): string {
  const trimmed = raw === undefined ? '' : raw.trim();
  if (trimmed !== '' && isAbsolute(trimmed)) {
    return resolve(trimmed);
  }
  const repoRoot = findRepoRoot(dirname(fileURLToPath(import.meta.url)));
  if (trimmed === '') {
    return resolve(repoRoot, 'workspaces');
  }
  return resolve(repoRoot, trimmed);
}

function findRepoRoot(startDir: string): string {
  let current = resolve(startDir);
  for (;;) {
    if (existsSync(join(current, 'pnpm-workspace.yaml'))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      throw new Error('Repo root not found. Expected pnpm-workspace.yaml.');
    }
    current = parent;
  }
}
