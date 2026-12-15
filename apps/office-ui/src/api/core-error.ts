export class CoreApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'CoreApiError';
    this.status = status;
  }
}

export function coreErrorFromBody(status: number, body: string): CoreApiError {
  const message = readMessage(body);
  return new CoreApiError(status, message === '' ? `Control Plane returned ${status}.` : message);
}

function readMessage(body: string): string {
  const trimmed = body.trim();
  if (trimmed === '') return '';
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!isRecord(parsed)) return trimmed;
    const raw = parsed.message;
    if (typeof raw === 'string') return raw;
    if (Array.isArray(raw) && raw.every((item) => typeof item === 'string')) return raw.join(' ');
    return trimmed;
  } catch {
    return trimmed;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
