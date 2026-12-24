/** Number of `.avatar-tone-*` classes defined in src/index.css. */
export const AVATAR_TONE_COUNT = 8;

/** Stable tint index for a player, so the same person has the same colour on every screen. */
export function avatarToneFor(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Mix the high bits in: ids that share a long prefix otherwise cluster on a few tones.
  hash ^= hash >>> 15;
  return (hash >>> 0) % AVATAR_TONE_COUNT;
}

/** One or two initials: first and last word, or the first two letters of a single name. */
export function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = Array.from(words[0]);
  if (words.length === 1) return first.slice(0, 2).join('').toUpperCase();
  return `${first[0]}${Array.from(words[words.length - 1])[0]}`.toUpperCase();
}
