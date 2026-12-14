/** Mulberry32 — fast seeded PRNG, returns [0, 1). */
export function createRng(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/** Uniform random unit vector. */
export function randomUnitVector(rng: () => number, out: [number, number, number]): void {
  // Marsaglia method
  let x: number
  let y: number
  let s: number
  do {
    x = rng() * 2 - 1
    y = rng() * 2 - 1
    s = x * x + y * y
  } while (s >= 1 || s === 0)
  const z = 1 - 2 * s
  const scale = 2 * Math.sqrt(1 - s)
  out[0] = x * scale
  out[1] = y * scale
  out[2] = z
}
