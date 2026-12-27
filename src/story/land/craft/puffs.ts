import { hash, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { SPRAY } from '../land.constants'
import { FORE } from '../ground/ground.constants'
import type { Cell, Here } from '../here'
import type { Shuttle } from './shuttle'

const MOST = 420

/* Dust, spray and steam over the ground: each a place on it, a height and a way it goes. */
export interface Puff {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  r: number
  grow: number
  c: RGB
  a: number
  /* How hard it is pulled down; 0 floats. */
  fall?: number
  /* How high the ground lies that it came from. */
  on?: number
}

interface Flying extends Required<Puff> {
  age: number
}

export class Puffs {
  /* The dust of this world. */
  dust: RGB = [214, 172, 126]
  private all: Flying[] = []
  private n = 0
  private due = 0

  clear(): void {
    this.all.length = 0
  }

  /* They stay where they are as the ground under them is another that lies `by` from it. */
  carry(by: Cell): void {
    for (const p of this.all) {
      p.x -= by.col
      p.y -= by.row
    }
  }

  add(p: Puff): void {
    if (this.all.length < MOST) {
      this.all.push({ fall: 0, on: 0, ...p, age: 0 })
    }
  }

  /* What her engines stir up below her; `q` is how far she is down from space. */
  under(dt: number, { col, row, power, z }: Shuttle, q: number, here: Here): void {
    const fire = power.x * (q >= 1 ? 1 : smooth(0.8, 0.97, q))
    if (fire > 0.15 && here.ground !== null) {
      const low = Math.min(1, Math.max(0, 1 - (z.x - 4) / 60))
      this.blow(col, row, fire * low, here.wet(col, row) > 0, dt, here.height(col, row))
    }
  }

  /* The ring the engines blow outward: dust from dry ground, white water from wet. */
  blow(x: number, y: number, power: number, wet: boolean, dt: number, on = 0): void {
    this.due += dt * 46 * power
    for (; this.due >= 1; this.due--) {
      const k = this.n++
      const a = hash(k, 51) * TAU
      const v = 34 + 46 * hash(k, 52)
      const q = 8 + 10 * hash(k, 53)
      const out = { x: x + Math.cos(a) * q, y: y + Math.sin(a) * q * FORE, z: 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v * FORE, on }
      this.add(
        wet
          ? { ...out, vz: 16 + 26 * hash(k, 54), life: 0.7 + 0.4 * hash(k, 55), r: 0.8, grow: 0.8, c: SPRAY[1], a: 0.75 * power, fall: 60 }
          : { ...out, vz: 3 + 7 * hash(k, 54), life: 0.9 + 0.9 * hash(k, 55), r: 1.6, grow: 5, c: this.dust, a: 0.4 * power },
      )
    }
  }

  /* All round at once, where she strikes the ground. */
  burst(x: number, y: number): void {
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * TAU
      const v = 40 + 60 * hash(k, 71)
      this.add({ x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 10, z: 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: 8 + 26 * hash(k, 72), life: 1 + 1.1 * hash(k, 73), r: 2.4, grow: 8, c: this.dust, a: 0.55 })
    }
  }

  /* Drops from a boot set down in water. */
  splash(x: number, y: number, inks: readonly RGB[]): void {
    for (let k = 0; k < 4; k++) {
      const a = hash(this.n++, 57) * TAU
      this.add({ x, y, z: 2, vx: Math.cos(a) * 12, vy: Math.sin(a) * 8, vz: 12, life: 0.45, r: 0.6, grow: 0, c: inks[k % inks.length], a: 0.9, fall: 50 })
    }
  }

  step(dt: number): void {
    const e = Math.exp(-dt * 1.7)
    for (const p of this.all) {
      p.age += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z = Math.max(0, p.z + p.vz * dt)
      p.vz -= p.fall * dt
      p.vx *= e
      p.vy *= e
    }
    this.all = this.all.filter((p) => p.age < p.life && !(p.fall > 0 && p.z === 0))
  }

  /* Those over the rows from `back` up to `front`. */
  paint(s: Screen, x: (col: number) => number, y: (row: number) => number, back: number, front: number): void {
    for (const p of this.all) {
      if (p.y >= back && p.y < front) {
        paintPuff(s, p, Math.round(x(p.x)), Math.round(y(p.y) - p.z - p.on))
      }
    }
  }
}

function paintPuff(s: Screen, p: Pick<Flying, 'age' | 'life' | 'r' | 'grow' | 'a' | 'c'>, x: number, y: number): void {
  const f = p.age / p.life
  const r = p.r + p.grow * f
  const a = p.a * (1 - f * f)
  if (r < 1.2) {
    s.spread(x, y, x, y, a, (X, Y) => (Math.hypot(X - x, Y - y) < 0.5 ? p.c : null))
    return
  }
  const n = Math.ceil(r)
  s.spread(x - n, y - n, x + n, y + n, a, (X, Y, grain) => {
    const d = ((X - x) ** 2 + (Y - y) ** 2 * 1.5) / (r * r)
    return d < 1 && (1 - d) * 1.5 * (1 - f * 0.7) > grain ? p.c : null
  })
}
