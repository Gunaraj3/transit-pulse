/** FNV-1a 32-bit hash — small, fast and deterministic. */
export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Stable colour per identifier (used for routes discovered at runtime). */
export function colorFromString(input: string): string {
  return `hsl(${hashString(input) % 360}, 70%, 55%)`;
}
