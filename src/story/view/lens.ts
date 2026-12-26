import { clamp } from '../base/math'
import type { StorySystem, World } from '../system/storySystem'
import type { Camera } from './camera'
import { GROWS } from './whole.constants'

/* From space to the picture's cells, and back: the picture hangs on her. */
export class Lens {
  w = 0
  h = 0
  z = 1
  /* The cell she stands on. */
  px = 0
  py = 0
  /* How far the whole system is in the picture, 0 to 1, and how much larger than they are its worlds with their moons and its sun are then shown. */
  all = 0
  grow = 1
  sun = 1
  private bx = 0
  private by = 0

  constructor(private readonly system: Pick<StorySystem, 'worlds' | 'sunR'> | null = null) {}

  /* She stands on whole cells and moves to the next only when well past it: she never trembles against the picture. */
  set(c: Camera, w: number, h: number, sx: number, sy: number): void {
    this.w = w
    this.h = h
    this.z = c.zoom
    this.all = 0
    this.grow = this.sun = 1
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

  /* The rounds of the moons have room enough to grow by less than the worlds, or they would cross those of the next planet. */
  private get rounds(): number {
    return this.grow ** GROWS.rounds
  }

  /* Where a world's middle is on the picture, and its radius there: a moon keeps to its planet as that grows. */
  wx({ x, parent }: World): number {
    return parent === null ? this.x(x) : this.x(parent.x + (x - parent.x) * this.rounds)
  }

  wy({ y, parent }: World): number {
    return parent === null ? this.y(y) : this.y(parent.y + (y - parent.y) * this.rounds)
  }

  wr({ r }: World): number {
    return r * this.z * this.grow
  }

  /* How many cells what is at a place of space gives way to the worlds and the sun there, as they are shown larger than they are. */
  aside(x: number, y: number): { x: number; y: number } {
    const out = { x: 0, y: 0 }
    if (this.all === 0 || this.system === null) {
      return out
    }
    const { system, z } = this
    const push = (dx: number, dy: number, room: number, grow: number): void => {
      const d = Math.hypot(dx, dy)
      const by = (grow - 1) * (d < room ? 1 : (room / d) * clamp(1 - (d / room - 1) / GROWS.fades)) * z
      out.x += dx * by
      out.y += dy * by
    }
    push(x, y, system.sunR * GROWS.by, this.sun)
    for (const w of system.worlds) {
      if (w.parent === null) {
        push(x - w.x, y - w.y, w.room, this.grow)
      }
    }
    return out
  }

  /* Whether one sees anything within `share` of its radii about a world, and so many cells more. */
  has(w: World, share = 1, more = 0): boolean {
    const a = this.wx(w)
    const b = this.wy(w)
    const q = this.wr(w) * share + more
    return a > -q && b > -q && a < this.w + q && b < this.h + q
  }

  sees(x: number, y: number, r: number): boolean {
    const a = this.x(x)
    const b = this.y(y)
    const q = r * this.z
    return a > -q && b > -q && a < this.w + q && b < this.h + q
  }
}
