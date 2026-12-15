import { Module } from '@nestjs/common';
import type { AgyExecutor } from '@jarvis/shared';
import { readCoreEnv } from '../config/env.js';
import { AGY_EXECUTOR } from './executor.tokens.js';
import { SimulatedAgyExecutor } from './simulated-agy.executor.js';
import { StubAgyExecutor } from './stub-agy.executor.js';

@Module({
  providers: [
    StubAgyExecutor,
    SimulatedAgyExecutor,
    {
      provide: AGY_EXECUTOR,
      useFactory: (stub: StubAgyExecutor, sim: SimulatedAgyExecutor): AgyExecutor => {
        return readCoreEnv().executorMode === 'sim' ? sim : stub;
      },
      inject: [StubAgyExecutor, SimulatedAgyExecutor],
    },
  ],
  exports: [StubAgyExecutor, AGY_EXECUTOR],
})
export class ExecutorModule {}
