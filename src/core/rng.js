// Seeded deterministic RNG (mulberry32). Deterministic sim => reproducible runs & saves.

export class RNG {
  constructor(seed = 1) {
    this.seed = seed >>> 0;
    this.state = this.seed;
  }

  // Returns float in [0, 1).
  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Integer in [min, max] inclusive.
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  // Float in [min, max).
  float(min, max) {
    return min + this.next() * (max - min);
  }

  // Random element of an array.
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }

  // Weighted pick. entries: [{ item, weight }, ...]
  weighted(entries) {
    let total = 0;
    for (const e of entries) total += e.weight;
    let r = this.next() * total;
    for (const e of entries) {
      r -= e.weight;
      if (r <= 0) return e.item;
    }
    return entries[entries.length - 1].item;
  }

  bool(p = 0.5) {
    return this.next() < p;
  }

  // Fisher-Yates shuffle in place.
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  serialize() {
    return { seed: this.seed, state: this.state };
  }

  static deserialize(data) {
    const r = new RNG(data.seed);
    r.state = data.state >>> 0;
    return r;
  }
}
