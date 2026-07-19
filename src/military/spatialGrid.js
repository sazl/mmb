// Uniform bucket grid for O(1) neighbor queries during target acquisition. Rebuilt each tick
// (clearing is cheap). Cell size ~ typical engagement range so a query touches a 3x3 block.
// Query results are written into a reused out-array to avoid per-call allocation.

export class SpatialGrid {
  constructor(worldW, worldH, cell = 6) {
    this.cell = cell;
    this.cols = Math.ceil(worldW / cell) + 1;
    this.rows = Math.ceil(worldH / cell) + 1;
    this.buckets = new Array(this.cols * this.rows);
    for (let i = 0; i < this.buckets.length; i++) this.buckets[i] = [];
  }

  clear() {
    for (let i = 0; i < this.buckets.length; i++) this.buckets[i].length = 0;
  }

  _cellIndex(x, y) {
    let gx = (x / this.cell) | 0, gy = (y / this.cell) | 0;
    if (gx < 0) gx = 0; else if (gx >= this.cols) gx = this.cols - 1;
    if (gy < 0) gy = 0; else if (gy >= this.rows) gy = this.rows - 1;
    return gy * this.cols + gx;
  }

  insert(id, x, y) {
    this.buckets[this._cellIndex(x, y)].push(id);
  }

  // Collect candidate ids within radius r of (x,y) into `out`. Returns `out`.
  query(x, y, r, out) {
    out.length = 0;
    const c = this.cell;
    let x0 = ((x - r) / c) | 0, x1 = ((x + r) / c) | 0;
    let y0 = ((y - r) / c) | 0, y1 = ((y + r) / c) | 0;
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0;
    if (x1 >= this.cols) x1 = this.cols - 1;
    if (y1 >= this.rows) y1 = this.rows - 1;
    for (let gy = y0; gy <= y1; gy++) {
      const row = gy * this.cols;
      for (let gx = x0; gx <= x1; gx++) {
        const b = this.buckets[row + gx];
        for (let k = 0; k < b.length; k++) out.push(b[k]);
      }
    }
    return out;
  }
}
