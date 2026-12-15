import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const coreDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const child = spawn(process.execPath, ['--watch', 'dist/main.js'], {
  cwd: coreDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    AGY_EXECUTOR_MODE: 'sim',
  },
});

child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
