import { join } from 'node:path';
import { readCoreEnv } from '../config/env.js';

export const PRODUCT_FACTORY_RUNTIME_DIR = Symbol('PRODUCT_FACTORY_RUNTIME_DIR');

export function productFactoryRuntimeDir(): string {
  return join(readCoreEnv().workspacesDir, '_runtime', 'product-factory');
}
