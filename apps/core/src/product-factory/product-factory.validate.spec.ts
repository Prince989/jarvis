import { describe, expect, it } from 'vitest';
import { runRequest } from './product-factory.fixtures.js';
import { validateStartProductRun } from './product-factory.validate.js';

describe('validateStartProductRun', () => {
  it('rejects null, arrays, blank fields, a non-execution model, and a bad signal', () => {
    expect(() => validateStartProductRun(null)).toThrow(/unreadable/);
    expect(() => validateStartProductRun([])).toThrow(/unreadable/);
    const nullModels: unknown = { ...runRequest(), stageModels: null };
    const arrayModels: unknown = { ...runRequest(), stageModels: [] };
    const blank: unknown = { ...runRequest(), productName: '  ' };
    const signal: unknown = { ...runRequest(), signal: {} };
    const hydrogen: unknown = {
      ...runRequest(),
      stageModels: { ...runRequest().stageModels, '04_build': 'free-tier-hydrogen' },
    };
    expect(() => validateStartProductRun(nullModels)).toThrow(/stageModels/);
    expect(() => validateStartProductRun(arrayModels)).toThrow(/stageModels/);
    expect(() => validateStartProductRun(hydrogen)).toThrow(/04_build/);
    expect(() => validateStartProductRun(blank)).toThrow(/productName/);
    expect(() => validateStartProductRun(signal)).toThrow(/signal/);
  });
});
