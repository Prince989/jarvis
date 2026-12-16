import { describe, expect, it } from 'vitest';
import { ARCH, BUILD, DESIGN, PRD, QA_PASS, RELEASE, qaFail, runRequest, script } from './product-factory.fixtures.js';
import { qaReportLabel, qaTicketsLabel, releaseLabel, runtimeBriefLabel } from './product-factory.labels.js';
import { openFactory } from './product-factory.spec-support.js';

describe('ProductFactoryService', () => {
  it('releases a one-cycle run and keeps QA blind', async () => {
    const harness = await openFactory();
    try {
      for (const body of [PRD, ARCH, DESIGN, BUILD, QA_PASS, RELEASE]) harness.stub.enqueue(script(body));
      const state = await harness.service.runPipeline(runRequest());
      expect(state.status).toBe('released');
      expect(state.releaseSignoffPath).toBe(releaseLabel('queue'));
      expect(await harness.disk.readText(releaseLabel('queue'))).toContain('Launch Decision');
      const qa = harness.prompts.find((_, index) => harness.taskRefs[index]?.endsWith(':05_qa:c1'));
      expect(qa).toContain('PRD_MARKER');
      expect(qa).toContain('DESIGN_MARKER');
      expect(qa).toContain('RUNTIME_BRIEF_MARKER');
      expect(qa?.includes('ARCH_SECRET_SENTINEL')).toBe(false);
      expect(qa?.includes('BUILD_SECRET_SENTINEL')).toBe(false);
    } finally {
      await harness.cleanup();
    }
  });

  it('repairs a failed QA cycle from the ticket file and then releases', async () => {
    const harness = await openFactory();
    try {
      for (const body of [PRD, ARCH, DESIGN, BUILD, qaFail('ticket-1'), BUILD, QA_PASS, RELEASE]) {
        harness.stub.enqueue(script(body));
      }
      const readText = harness.disk.readText.bind(harness.disk);
      harness.disk.readText = async (label: string): Promise<string> => {
        const body = await readText(label);
        if (label.endsWith('/state.json')) return body;
        return `${body}\nDISK_MARKER:${label}`;
      };
      const state = await harness.service.runPipeline(runRequest({ projectId: 'repair' }));
      expect(state.status).toBe('released');
      expect(state.artifacts.map((artifact) => artifact.artifactPath)).toContain(runtimeBriefLabel('repair', 1));
      expect(state.artifacts.map((artifact) => artifact.artifactPath)).toContain(runtimeBriefLabel('repair', 2));
      expect(state.qaCycles.map((cycle) => cycle.verdict)).toEqual(['FAIL', 'PASS']);
      const qa = harness.prompts.find((_, index) => harness.taskRefs[index]?.endsWith(':05_qa:c1'));
      const secondBuild = harness.prompts.find((_, index) => harness.taskRefs[index]?.endsWith(':04_build:c2'));
      const release = harness.prompts.find((_, index) => harness.taskRefs[index]?.endsWith(':06_release:c2'));
      expect(qa).toContain(`DISK_MARKER:${runtimeBriefLabel('repair', 1)}`);
      expect(secondBuild).toContain(`DISK_MARKER:${qaTicketsLabel('repair', 1)}`);
      expect(secondBuild).toContain('ticket-1');
      expect(release).toContain(`DISK_MARKER:${qaReportLabel('repair', 2)}`);
      expect(harness.taskRefs).toContain('pf:repair:06_release:c2');
    } finally {
      await harness.cleanup();
    }
  });
});
