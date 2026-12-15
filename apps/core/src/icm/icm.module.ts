import { Module } from '@nestjs/common';
import { readCoreEnv } from '../config/env.js';
import { IcmController } from './icm.controller.js';
import { IcmService } from './icm.service.js';

@Module({
  controllers: [IcmController],
  providers: [
    {
      provide: IcmService,
      useFactory: (): IcmService => new IcmService(readCoreEnv().workspacesDir),
    },
  ],
})
export class IcmModule {}
