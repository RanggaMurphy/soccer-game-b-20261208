// Meridian Cup — input.js
// Keyboard + mouse state with per-frame edge detection ("pressed" fires
// once per keydown) and canvas-coordinate mouse tracking. The canvas is
// rendered at a fixed 1280x800 and CSS-scaled, so client coordinates are
// mapped through the element's bounding rect.

import { VIEW_W, VIEW_H } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set(); // currently held codes
    this.pressed = new Set(); // edge-triggered this frame
    this.mouse = {
      x: VIEW_W / 2,
      y: VIEW_H / 2,
      down: false,
      downX: 0,
      downY: 0,
      downTime: 0,
      aiming: false,
    };
    // Clicks queued this frame, in canvas coordinates.
    this.clicks = [];
    this._onKeyDown = (e) => {
      const c = e.code;
      if (
        c === 'ArrowUp' || c === 'ArrowDown' || c === 'ArrowLeft' || c === 'ArrowRight' ||
        c === 'Space' || c === 'Tab'
      ) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(c);
      this.down.add(c);
      if (this.onFirstGesture) this.onFirstGesture();
    };
    this._onKeyUp = (e) => {
      this.down.delete(e.code);
    };
    this._toCanvas = (e) => {
      const r = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * VIEW_W,
        y: ((e.clientY - r.top) / r.height) * VIEW_H,
      };
    };
    this._onMouseMove = (e) => {
      const p = this._toCanvas(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
    };
    this._onMouseDown = (e) => {
      if (e.button !== 0) return;
      const p = this._toCanvas(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.down = true;
      this.mouse.downX = p.x;
      this.mouse.downY = p.y;
      this.mouse.downTime = performance.now();
      this.mouse.aiming = true;
      if (this.onFirstGesture) this.onFirstGesture();
    };
    this._onMouseUp = (e) => {
      if (e.button !== 0) return;
      const p = this._toCanvas(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      const wasDown = this.mouse.down;
      this.mouse.down = false;
      this.mouse.aiming = false;
      if (wasDown) {
        this.clicks.push({
          x: p.x,
          y: p.y,
          drag: Math.hypot(p.x - this.mouse.downX, p.y - this.mouse.downY) > 14,
          holdMs: performance.now() - this.mouse.downTime,
        });
      }
    };
    this._onBlur = () => {
      this.down.clear();
      this.mouse.down = false;
      this.mouse.aiming = false;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    canvas.addEventListener('mousemove', this._onMouseMove);
    canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    // Assigned by main.js: resumes audio on first interaction.
    this.onFirstGesture = null;
  }

  isDown(code) {
    return this.down.has(code);
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  // Movement axis from WASD or arrow keys. Normalised.
  moveAxis() {
    let x = 0;
    let y = 0;
    if (this.down.has('KeyA') || this.down.has('ArrowLeft')) x -= 1;
    if (this.down.has('KeyD') || this.down.has('ArrowRight')) x += 1;
    if (this.down.has('KeyW') || this.down.has('ArrowUp')) y -= 1;
    if (this.down.has('KeyS') || this.down.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  get sprinting() {
    return this.down.has('ShiftLeft') || this.down.has('ShiftRight');
  }

  // How long Space has been held, in seconds (for shot power). Tracked
  // by the match loop via noteShotHeld / reset.
  get shooting() {
    return this.down.has('Space') || this.down.has('KeyK');
  }

  // Consume and return the clicks queued since the last frame.
  takeClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }

  // Call at the end of each frame so edges only fire once.
  endFrame() {
    this.pressed.clear();
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.canvas.removeEventListener('mousemove', this._onMouseMove);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
  }
}
