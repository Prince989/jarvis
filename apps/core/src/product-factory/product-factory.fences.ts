export interface OpenFence {
  readonly char: '`' | '~';
  readonly length: number;
}

export function advanceFence(open: OpenFence | undefined, line: string): OpenFence | undefined {
  if (open === undefined) return readOpener(line);
  return closesOpenFence(line, open) ? undefined : open;
}

export function outsideLines(raw: string): readonly string[] {
  const lines: string[] = [];
  let fence: OpenFence | undefined;
  for (const line of raw.split(/\r?\n/)) {
    const next = advanceFence(fence, line);
    const crossed = next !== fence;
    fence = next;
    if (!crossed && fence === undefined) lines.push(line);
  }
  return lines;
}

export function matchFenceOpen(line: string): { readonly fence: OpenFence; readonly info: string } | undefined {
  const matched = /^(`{3,}|~{3,})(.*)$/.exec(line);
  const marker = matched?.[1];
  const info = matched?.[2] ?? '';
  if (marker === undefined) return undefined;
  const char = marker.startsWith('`') ? '`' : '~';
  if (char === '`' && info.includes('`')) return undefined;
  return { fence: { char, length: marker.length }, info };
}

function readOpener(line: string): OpenFence | undefined {
  return matchFenceOpen(line)?.fence;
}

function closesOpenFence(line: string, open: OpenFence): boolean {
  const matched = /^(`{3,}|~{3,})[ \t]*$/.exec(line);
  const marker = matched?.[1];
  if (marker === undefined || !marker.startsWith(open.char)) return false;
  return marker.length >= open.length;
}
