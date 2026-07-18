/**
 * Return a collision-resistant ID that can safely survive backup merges.
 *
 * WHY: Friendly numbers such as Tree #014 can collide between sites or devices.
 * UUIDs are the real identity; friendly numbers are only labels for humans.
 */
export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  // COMPATIBILITY: Extremely old browsers may lack randomUUID. This fallback
  // still uses cryptographic random bytes when available.
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
