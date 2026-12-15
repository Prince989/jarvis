export function readCoreUrl(): string {
  const raw = import.meta.env.VITE_CORE_URL;
  if (typeof raw !== 'string' || raw.trim() === '') return 'http://127.0.0.1:3000';
  return raw.trim().replace(/\/$/, '');
}
