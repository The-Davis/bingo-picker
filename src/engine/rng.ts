/**
 * Deterministic seeded PRNG utilities (xmur3 string hash + Mulberry32).
 * Allows players or facilitators to reproduce an exact sequence of picks
 * from a manual seed, and guarantees fresh non-repeating seeds on BINGO reset.
 */

export function hashSeed(seed: string): number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function createPrng(seed: string): () => number {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithSeed<T>(items: readonly T[], seed: string): T[] {
  const copy = [...items];
  const random = createPrng(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateRandomSeed(previousSeed?: string): string {
  const makeCandidate = (): string => {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(2);
      crypto.getRandomValues(buf);
      const partA = (buf[0] % 9000) + 1000;
      const partB = (buf[1] % 9000) + 1000;
      return `${partA}-${partB}`;
    }
    const partA = Math.floor(1000 + Math.random() * 9000);
    const partB = Math.floor(1000 + Math.random() * 9000);
    return `${partA}-${partB}`;
  };

  let candidate = makeCandidate();
  let attempts = 0;
  while (previousSeed && candidate === previousSeed && attempts < 10) {
    candidate = makeCandidate();
    attempts++;
  }
  return candidate;
}
