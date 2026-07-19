// Object pool to eliminate GC churn in hot paths (projectiles, particles, damage numbers,
// scratch query arrays). Never allocate transient objects inside per-tick/per-frame loops.

export class Pool {
  constructor(make, reset, initial = 256) {
    this.make = make;
    this.reset = reset;
    this.free = [];
    for (let i = 0; i < initial; i++) this.free.push(make());
  }

  obtain() {
    return this.free.length ? this.free.pop() : this.make();
  }

  release(o) {
    if (this.reset) this.reset(o);
    this.free.push(o);
  }
}

// A reusable scratch array to receive query results without allocation.
export const scratchIds = [];
