import type { Camera } from './camera'

/* From space to the picture's cells, and back: the picture hangs on her. */
export class Lens {
  w = 0
  h = 0
  z = 1
  /* The cell she stands on. */
  px = 0
  py = 0
  private bx = 0
  private by = 0

  /* She stands on whole cells and moves to the next only when well past it: she never trembles against the picture. */
  set(c: Camera, w: number, h: number, sx: number, sy: number): void {
    this.w = w
    this.h = h
    this.z = c.zoom
    const tx = w / 2 + (sx - c.x) * c.zoom
    const ty = h / 2 + (sy - c.y) * c.zoom
    if (Math.abs(tx - this.px) > 0.8) {
      this.px = Math.round(tx)
    }
    if (Math.abs(ty - this.py) > 0.8) {
      this.py = Math.round(ty)
    }
    this.bx = this.px - sx * c.zoom
    this.by = this.py - sy * c.zoom
  }

  /* The picture hangs on a place of space at a cell instead, for a landing, and she on another cell. */
  hang(vx: number, vy: number, x: number, y: number, z: number, px: number, py: number): void {
    this.z = z
    this.px = px
    this.py = py
    this.bx = x - vx * z
    this.by = y - vy * z
  }

  /* Everything but her moves aside by so many cells. */
  slide(dx: number, dy: number): void {
    this.bx += dx
    this.by += dy
  }

  x(v: number): number {
    return v * this.z + this.bx
  }

  y(v: number): number {
    return v * this.z + this.by
  }

  ux(v: number): number {
    return (v - this.bx) / this.z
  }

  uy(v: number): number {
    return (v - this.by) / this.z
  }

  sees(x: number, y: number, r: number): boolean {
    const a = this.x(x)
    const b = this.y(y)
    const q = r * this.z
    return a > -q && b > -q && a < this.w + q && b < this.h + q
  }
}
