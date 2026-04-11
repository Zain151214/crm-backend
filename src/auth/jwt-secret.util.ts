export function getJwtSecret(): string {
  const raw = process.env.JWT_SECRET?.trim();
  if (raw) {
    return raw;
  }
  throw new Error('JWT_SECRET is not set');
}
