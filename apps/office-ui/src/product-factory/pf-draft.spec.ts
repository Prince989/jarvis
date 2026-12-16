import { describe, expect, it } from 'vitest';
import { modelErrors, presetProduct, productDraftErrors, suggestProjectId } from './pf-draft.js';

describe('product draft', () => {
  it('requires a safe id, a name, a brief, and six execution models', () => {
    const preset = presetProduct();
    expect(suggestProjectId('Queue Board')).toBe('queue-board');
    expect(productDraftErrors({ ...preset, projectId: 'queue', productName: 'Queue', ideaBrief: 'Ship it.' })).toEqual([]);
    expect(productDraftErrors({ ...preset, projectId: 'Bad Id', productName: 'Queue', ideaBrief: 'Ship it.' }).join(' ')).toContain('safe id');
    expect(productDraftErrors({ ...preset, projectId: 'queue', productName: '  ', ideaBrief: 'Ship it.' }).join(' ')).toContain('Product name');
    expect(productDraftErrors({ ...preset, projectId: 'queue', productName: 'Queue', ideaBrief: '  ' }).join(' ')).toContain('Idea brief');
    const models: unknown = {
      '01_product': 'argon',
      '02_architecture': 'hydrogen-high',
      '03_design': 'argon',
      '04_build': 'free-tier-hydrogen',
      '05_qa': 'hydrogen-high',
      '06_release': 'flash',
    };
    expect(modelErrors(models).join(' ')).toContain('04_build');
    expect(modelErrors(null)).toEqual(['stageModels was unreadable.']);
  });
});