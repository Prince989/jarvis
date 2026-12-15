import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { readCoreEnv } from './config/env.js';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const env = readCoreEnv();
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: [...env.corsOrigins] });
  await app.listen(env.port, env.host);
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Control Plane failed to start.';
  console.error(message);
  process.exitCode = 1;
});
