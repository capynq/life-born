import { bayer, clamp, hash, mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Part } from '../../flight/needs'
import { SEAM, SEAM_WAY } from '../hands.constants'
import { COLD_BEAD, GAP, PLATES } from '../things/inks.constants'
import type { Item } from '../things/load'
import { paintLoad } from '../things/load'

export interface Spot {
  x: number
  y: number
}

/* Where hand and pointer are in one step of time, in the picture of the ground. */
export interface Reach {
  x: number
  y: number
  held: boolean
  /* The key of the hands: down now, and just pressed. */
  key: boolean
  pressed: boolean
  /* The way one pushes. */
  wx: number
  wy: number
}

const ROUND_BEAD = [[1, 0], [-1, 0], [0, -1], [1, -1], [-1, -1], [0, -2]] as const

function layWay(shape: number): Spot[] {
  const way: Spot[] = []
  for (let k = 0; k + 1 < SEAM_WAY.length; k++) {
    const [a, b] = SEAM_WAY[k]
    const [c, d] = SEAM_WAY[k + 1]
    const n = Math.round(Math.hypot(c - a, d - b))
    for (let q = 0; q < n; q++) {
      way.push({ x: mix(a, c, q / n), y: mix(b, d, q / n) + (hash(way.length + shape * 50, 57) - 0.5) * 0.9 })
    }
  }
  return way
}

/* From white over gold to silver, as it cools. */
function beadInk(h: number): RGB {
  if (h > 0.6) {
    const k = (h - 0.6) / 0.4
    return [255, mix(214, 252, k), mix(120, 236, k)]
  }
  return h > 0.25 ? [250, mix(110, 214, (h - 0.25) / 0.35), 70] : COLD_BEAD
}

/* The gap round a plate that was set on: open and glowing dim, white where the flame is, a silver bead when it has cooled. */
export class Seam {
  readonly item: Item
  left: number
  private readonly way: Spot[]
  /* 0 open, else how hot the bead still is, never quite 0. */
  private readonly bead: Float32Array
  private gone = 0

  /* A lump is beaten flat as it is set on. */
  constructor(readonly part: Part, item: Item) {
    this.item = { ...item, shape: item.shape % PLATES }
    this.way = layWay(item.shape)
    this.bead = new Float32Array(this.way.length)
    this.left = this.way.length
  }

  private index(x: number, y: number, open: number): number {
    let best = Infinity
    let out = 0
    this.way.forEach((k, q) => {
      const d = Math.hypot(k.x - x, k.y - y) + (this.bead[q] > 0 ? open : 0)
      if (d < best) {
        best = d
        out = q
      }
    })
    return out
  }

  start(): Spot {
    return this.way[Math.max(0, this.bead.findIndex((v) => v === 0))]
  }

  nearest(x: number, y: number, r: number): Spot | null {
    const k = this.way[this.index(x, y, 1.2)]
    return Math.hypot(k.x - x, k.y - y) < r ? k : null
  }

  /* `d` cells on from a place under a push (wx, wy), whichever way the seam bends there. */
  along(at: Spot, wx: number, wy: number, d: number): Spot {
    const { way } = this
    const q = this.index(at.x, at.y, 0)
    const last = way.length - 1
    let to = q
    let most = 0.2
    for (const e of [-1, 1]) {
      const n = way[clamp(q + e * 2, 0, last)]
      const dx = n.x - way[q].x
      const dy = n.y - way[q].y
      const v = (dx * wx + dy * wy) / (Math.hypot(dx, dy) || 1)
      if (v > most) {
        most = v
        to = clamp(q + e, 0, last)
      }
    }
    return to === q ? at : toward(at, way[to], d)
  }

  /* The flame is here; true while there was still something open under it. */
  melt(x: number, y: number, r: number): boolean {
    let fresh = false
    this.way.forEach((k, q) => {
      if (Math.hypot(k.x - x, k.y - y) <= r) {
        if (this.bead[q] === 0) {
          this.left--
          fresh = true
        }
        this.bead[q] = 1
      }
    })
    return fresh
  }

  /* True when it is closed and cold and she wears the plate as her own. */
  step(dt: number): boolean {
    for (let k = 0; k < this.bead.length; k++) {
      if (this.bead[k] > 0) {
        this.bead[k] = Math.max(SEAM.least, this.bead[k] - dt * SEAM.cools)
      }
    }
    if (this.left === 0) {
      this.gone += dt
    }
    return this.gone > SEAM.gone
  }

  paint(p: Screen, x: number, y: number, t: number): void {
    const show = clamp((SEAM.gone - this.gone) / SEAM.fades)
    if (show > 0.99) {
      paintLoad(p, this.item, x, y + 2, t)
    }
    this.way.forEach((k, q) => {
      const X = Math.round(x + k.x)
      const Y = Math.round(y + k.y)
      const h = this.bead[q]
      if (h === 0) {
        p.ink(X, Y, GAP)
        p.ink(X, Y + 1, GAP, 0.7)
        p.add(X, Y, 255, 110, 50, 0.45 + 0.25 * Math.sin(t * 3 + q * 0.3))
        return
      }
      if (show > bayer(X, Y)) {
        const c = beadInk(h)
        p.ink(X, Y, c)
        p.ink(X, Y + 1, c, 0.55)
      }
      for (const [a, b] of h > 0.3 ? ROUND_BEAD : []) {
        p.add(X + a, Y + b, 255, 170, 80, 0.3 * h)
      }
    })
  }
}

/* So many cells of the way from one place to another, never past it. */
export function toward(from: Spot, to: Spot, most: number): Spot {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const d = Math.hypot(dx, dy)
  const k = d === 0 ? 0 : Math.min(d, most) / d
  return { x: from.x + dx * k, y: from.y + dy * k }
}
