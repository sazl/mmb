// Input manager: normalizes mouse + keyboard into queryable state plus high-level
// callbacks (click, drag, wheel, key press). Systems poll state each frame; the loop
// wires camera panning. Kept decoupled from camera/game logic.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.mouse = { x: 0, y: 0, down: false, button: -1 };
    this.prevMouse = { x: 0, y: 0 };
    this.dragging = false;
    this.dragButton = -1;
    this.dragStart = { x: 0, y: 0 };
    this.dragMoved = false;
    this.keys = new Set();
    this.wheelDelta = 0;

    // Callback hooks (assigned by main).
    this.onClick = null;       // (x, y, button) => void  — a click without drag
    this.onDragStart = null;   // (x, y, button)
    this.onDrag = null;        // (dx, dy, x, y, button)
    this.onDragEnd = null;     // (x, y, button)
    this.onWheel = null;       // (deltaY, x, y)
    this.onMove = null;        // (x, y)
    this.onKey = null;         // (key, isDown)
    this.onContext = null;     // (x, y) right-click convenience

    this._bind();
  }

  _pos(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (this.canvas.width / r.width),
      y: (e.clientY - r.top) * (this.canvas.height / r.height),
    };
  }

  _bind() {
    const c = this.canvas;

    c.addEventListener('mousedown', (e) => {
      const p = this._pos(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.mouse.down = true;
      this.mouse.button = e.button;
      this.dragButton = e.button;
      this.dragStart = { x: p.x, y: p.y };
      this.dragMoved = false;
      this.dragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      const p = this._pos(e);
      this.prevMouse = { x: this.mouse.x, y: this.mouse.y };
      this.mouse.x = p.x; this.mouse.y = p.y;
      if (this.onMove) this.onMove(p.x, p.y);
      if (this.mouse.down) {
        const dx = p.x - this.prevMouse.x;
        const dy = p.y - this.prevMouse.y;
        const distFromStart = Math.hypot(p.x - this.dragStart.x, p.y - this.dragStart.y);
        if (!this.dragging && distFromStart > 4) {
          this.dragging = true;
          this.dragMoved = true;
          if (this.onDragStart) this.onDragStart(this.dragStart.x, this.dragStart.y, this.dragButton);
        }
        if (this.dragging && this.onDrag) {
          this.onDrag(dx, dy, p.x, p.y, this.dragButton);
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.mouse.down) return;
      const p = this._pos(e);
      const wasDragging = this.dragging;
      const btn = this.dragButton;
      this.mouse.down = false;
      this.mouse.button = -1;
      if (wasDragging) {
        if (this.onDragEnd) this.onDragEnd(p.x, p.y, btn);
      } else {
        if (this.onClick) this.onClick(p.x, p.y, btn);
      }
      this.dragging = false;
      this.dragButton = -1;
    });

    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = this._pos(e);
      this.wheelDelta += e.deltaY;
      if (this.onWheel) this.onWheel(e.deltaY, p.x, p.y);
    }, { passive: false });

    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const p = this._pos(e);
      if (this.onContext) this.onContext(p.x, p.y);
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      // Don't swallow keys while typing in an input field.
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      this.keys.add(e.key.toLowerCase());
      if (this.onKey) this.onKey(e.key.toLowerCase(), true, e);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
      if (this.onKey) this.onKey(e.key.toLowerCase(), false, e);
    });

    // Release keys if the window loses focus (prevents stuck keys).
    window.addEventListener('blur', () => this.keys.clear());
  }

  isDown(key) {
    return this.keys.has(key);
  }
}
