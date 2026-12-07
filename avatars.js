export function normalizeAvatarUrl(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length > 2048) throw new TypeError('La foto debe ser una URL HTTPS de hasta 2048 caracteres.');
  if (!value.trim()) return '';
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' || url.username || url.password) throw new TypeError('La foto debe usar una URL HTTPS sin credenciales.');
  return url.href;
}
