export function parsePage(value: unknown, fallback = 1): number {
  const n = typeof value === 'number' ? value : parseInt(String(value), 10);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

export function parseLimit(value: unknown, fallback = 20, max = 100): number {
  const n = typeof value === 'number' ? value : parseInt(String(value), 10);
  if (!Number.isFinite(n) || n < 1) {
    return fallback;
  }
  return Math.min(max, Math.floor(n));
}
