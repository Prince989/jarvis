import type { ProductFactoryStage, ProductRunState } from '@jarvis/shared';
import type { ProductFactoryDiskStore } from './product-factory-disk.store.js';
import {
  archLabel,
  designLabel,
  prdLabel,
  qaReportLabel,
  qaTicketsLabel,
  runtimeBriefLabel,
} from './product-factory.labels.js';
import {
  architecturePrompt,
  buildPrompt,
  designPrompt,
  productPrompt,
  qaPrompt,
  releasePrompt,
} from './product-factory.prompts.js';

export async function loadPrompt(
  disk: ProductFactoryDiskStore,
  state: ProductRunState,
  stage: ProductFactoryStage,
  cycle: number,
): Promise<string> {
  const id = state.projectId;
  if (stage === '01_product') return productPrompt(state.productName, state.ideaBrief);
  if (stage === '02_architecture') return architecturePrompt(await disk.readText(prdLabel(id)));
  if (stage === '03_design') {
    return designPrompt(await disk.readText(prdLabel(id)), await disk.readText(archLabel(id)));
  }
  if (stage === '04_build') {
    const tickets = cycle > 1 ? await disk.readText(qaTicketsLabel(id, cycle - 1)) : undefined;
    return buildPrompt(
      await disk.readText(prdLabel(id)),
      await disk.readText(archLabel(id)),
      await disk.readText(designLabel(id)),
      tickets,
    );
  }
  if (stage === '05_qa') {
    return qaPrompt(
      await disk.readText(prdLabel(id)),
      await disk.readText(designLabel(id)),
      await disk.readText(runtimeBriefLabel(id, cycle)),
    );
  }
  return releasePrompt(
    await disk.readText(prdLabel(id)),
    await disk.readText(archLabel(id)),
    await disk.readText(qaReportLabel(id, cycle)),
  );
}
