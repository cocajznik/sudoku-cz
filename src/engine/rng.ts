/** Seedovatelný PRNG (mulberry32) – stejné semínko = stejná hádanka. */
export interface Rng {
  next(): number; // [0, 1)
  int(n: number): number; // [0, n)
  shuffle<T>(arr: T[]): T[];
  pick<T>(arr: readonly T[]): T;
  seed: number;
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
  const int = (n: number): number => Math.floor(next() * n);
  return {
    seed,
    next,
    int,
    shuffle<T>(arr: T[]): T[] {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = int(i + 1);
        const t = arr[i];
        arr[i] = arr[j];
        arr[j] = t;
      }
      return arr;
    },
    pick<T>(arr: readonly T[]): T {
      return arr[int(arr.length)];
    },
  };
}
