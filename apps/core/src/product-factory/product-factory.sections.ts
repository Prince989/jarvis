import { advanceFence, type OpenFence } from './product-factory.fences.js';

export function sectionText(raw: string, heading: string): string {
  const body: string[] = [];
  let fence: OpenFence | undefined;
  let capture = false;
  for (const line of raw.split(/\r?\n/)) {
    const next = advanceFence(fence, line);
    const outside = next === fence && fence === undefined;
    if (outside && capture && /^#{1,2}\s/.test(line.trim())) break;
    if (outside && line.trim() === heading) {
      capture = true;
      fence = next;
      continue;
    }
    if (capture) body.push(line);
    fence = next;
  }
  const text = body.join('\n').trim();
  return /\S/.test(text) ? text : '';
}

export function countSectionHeading(raw: string, heading: string): number {
  let fence: OpenFence | undefined;
  let count = 0;
  for (const line of raw.split(/\r?\n/)) {
    const next = advanceFence(fence, line);
    if (next === fence && fence === undefined && line.trim() === heading) count += 1;
    fence = next;
  }
  return count;
}
