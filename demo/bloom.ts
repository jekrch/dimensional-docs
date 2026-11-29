// The Bloom filter the example's code facet quotes (dd:code
// demo/bloom.ts#BloomFilter), and the one its live figure runs.

export class BloomFilter {
  private bits: Uint8Array;

  constructor(readonly m: number, readonly k: number) {
    this.bits = new Uint8Array(Math.ceil(m / 8));
  }

  // Two hashes stand in for k (Kirsch and Mitzenmacher).
  positions(item: string): number[] {
    const h1 = hash32(item, 0x811c9dc5);
    const h2 = (hash32(item, 0x9747b28c) | 1) >>> 0;
    return Array.from({ length: this.k }, (_, i) => (h1 + i * h2) % this.m);
  }

  add(item: string) {
    for (const p of this.positions(item)) this.bits[p >> 3] |= 1 << (p & 7);
  }

  mightContain(item: string): boolean {
    return this.positions(item).every((p) => this.bits[p >> 3] & (1 << (p & 7)));
  }
}

function hash32(s: string, seed: number): number {
  let h = seed;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  // FNV-1a alone mixes its last characters poorly, so names that differ
  // only at the end land on related bits. MurmurHash3's finaliser fixes it.
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
