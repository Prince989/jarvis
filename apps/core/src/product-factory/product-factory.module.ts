import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module.js';
import { ExecutorModule } from '../executor/executor.module.js';
import { QuotaModule } from '../quota/quota.module.js';
import { ProductFactoryDiskStore } from './product-factory-disk.store.js';
import { ProductFactoryEventsHub } from './product-factory-events.hub.js';
import { ProductFactoryController } from './product-factory.controller.js';
import { ProductFactoryService } from './product-factory.service.js';
import { PRODUCT_FACTORY_RUNTIME_DIR, productFactoryRuntimeDir } from './product-factory.tokens.js';

@Module({
  imports: [QuotaModule, AlertsModule, ExecutorModule],
  controllers: [ProductFactoryController],
  providers: [
    ProductFactoryDiskStore,
    ProductFactoryEventsHub,
    ProductFactoryService,
    { provide: PRODUCT_FACTORY_RUNTIME_DIR, useFactory: productFactoryRuntimeDir },
  ],
  exports: [ProductFactoryService, PRODUCT_FACTORY_RUNTIME_DIR],
})
export class ProductFactoryModule {}
