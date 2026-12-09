/** Small seeded PRNG (mulberry32) so puzzles are reproducible in tests. */
export interface Rng {
  /** float in [0, 1) */
  next(): number;
  /** integer in [0, max) */
  int(max: number): number;
  shuffle<T>(items: T[]): T[];
  pick<T>(items: readonly T[]): T;
}

export function createRng(seed: number = (Math.random() * 2 ** 32) >>> 0): Rng {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (max: number) => Math.floor(next() * max);
  return {
    next,
    int,
    shuffle<T>(items: T[]): T[] {
      for (let i = items.length - 1; i > 0; i--) {
        const j = int(i + 1);
        [items[i], items[j]] = [items[j], items[i]];
      }
      return items;
    },
    pick<T>(items: readonly T[]): T {
      return items[int(items.length)];
    },
  };
}
