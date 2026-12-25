import type { TableNoise } from '../../../render/closer/land/noise'
import { hash32 } from '../../../sim/rng'
import { clamp, hash, mix } from '../../base/math'
import { FORE, MIDDLE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { reachOf } from './reach'
import type { OldPrint, YonderAsk } from '../yonder'
import { CLEFT, DRY, ISLE, STONE_FREE, TRAIL, WANDER } from '../yonder.constants'

/* A place about the landing: right along the brink, and out over it; both in cells of the ground's width. */
export interface Out {
  u: number
  v: number
}

export interface Isle extends Out {
  r: number
}

const SALT = 0x636c6566

/* Where the cleft runs on a ground: from one end to the other across the way, and to one side it opens into a bay that goes on past the edge, with islands of rock in it. */
export class CleftPlan {
  readonly isles: Isle[] = []
  readonly lump: Isle
  readonly wide: number
  /* The old prints from near the landing to the brink. */
  readonly trail: OldPrint[]
  private readonly bay: number
  private readonly side: number
  private readonly up: number
  private readonly key: number

  constructor({ south, pull }: YonderAsk, seed: number, readonly noise: TableNoise) {
    const reach = clamp(reachOf(pull), CLEFT.least, CLEFT.most)
    this.key = hash32(seed, SALT) & 0xffff
    this.side = hash(this.key, 1) < 0.5 ? -1 : 1
    this.up = south ? 1 : -1
    this.wide = reach * CLEFT.across
    this.bay = reach * CLEFT.bay
    const mid = CLEFT.begins + this.bay
    this.lump = { u: mid, v: CLEFT.rim + this.bay, r: ISLE.last }
    this.chain({ u: mid - reach * CLEFT.isles, v: this.brink(mid - reach * CLEFT.isles) }, reach)
    this.chain({ u: CLEFT.begins, v: CLEFT.rim + this.bay * CLEFT.back }, reach)
    this.isles.push(this.lump)
    this.trail = this.walk()
  }

  /* Islands from a place on the brink to the last one, the way between them no longer than one leaps. */
  private chain(from: Out, reach: number): void {
    const { lump } = this
    const far = Math.hypot(lump.u - from.u, lump.v - from.v)
    const most = reach * CLEFT.between
    const n = Math.max(1, Math.ceil((far - lump.r - most) / (most + ISLE.r * 2) - 0.25))
    const gap = (far - lump.r - ISLE.r * 2 * n) / (n + 1)
    const salt = this.key + this.isles.length
    for (let k = 1; k <= n; k++) {
      const along = (gap * k + ISLE.r * (2 * k - 1)) / far
      const off = (k % 2 === 0 ? 1 : -1) * reach * CLEFT.strays * (0.6 + 0.6 * hash(salt, k))
      this.isles.push({
        u: mix(from.u, lump.u, along) - ((lump.v - from.v) / far) * off,
        v: mix(from.v, lump.v, along) + ((lump.u - from.u) / far) * off,
        r: ISLE.r * (1 + ISLE.varies * (hash(salt, k + 20) - 0.5)),
      })
    }
  }

  /* Somebody went this way once, and came to the brink. */
  private walk(): OldPrint[] {
    const to = { u: -TRAIL.along, v: this.brink(-TRAIL.along) - TRAIL.ends }
    const far = Math.hypot(to.u, to.v)
    const steps = Math.floor((far - TRAIL.from) / TRAIL.stride)
    const on = (k: number): Out => {
      const q = mix(TRAIL.from / far, 1, k / steps)
      const off = Math.sin(q * 5 + this.key) * TRAIL.strays * Math.sin(Math.PI * q)
      return { u: to.u * q + (to.v / far) * off, v: to.v * q - (to.u / far) * off }
    }
    return Array.from({ length: steps + 1 }, (_, k) => {
      const [a, b] = [this.cell(on(k)), this.cell(on(k + 0.5))]
      const way = Math.atan2(b.row - a.row, b.col - a.col)
      const left = k % 2 === 0
      const aside = left ? -TRAIL.half : TRAIL.half
      return { col: Math.round(a.col - Math.sin(way) * aside), row: Math.round(a.row + Math.cos(way) * aside), left, way }
    })
  }

  /* The near side of the cleft, farther along: how far out one can go there. */
  brink(u: number): number {
    const { noise, key } = this
    return CLEFT.rim + CLEFT.wanders * (noise.fbm(u / WANDER.long + key, 7) - 0.5) * 2 * clamp(Math.abs(u) / WANDER.near + WANDER.least) + CLEFT.ragged * (noise.at(u / WANDER.tooth + key, 3) - 0.5)
  }

  at({ col, row }: Cell): Out {
    return { u: (col - MIDDLE.col) * this.side, v: ((row - MIDDLE.row) / FORE) * this.up }
  }

  cell({ u, v }: Out): Cell {
    return { col: MIDDLE.col + u * this.side, row: MIDDLE.row + v * this.up * FORE }
  }

  /* How far inside the cleft a place lies, in cells from the nearest brink; below 0 it is ground. Who asks for a whole column has its brink already. */
  inside({ u, v }: Out, brink = this.brink(u)): number {
    const { noise, key } = this
    const near = v - brink
    if (near < -DRY) {
      return near
    }
    const rough = CLEFT.ragged * (noise.at(v / WANDER.tooth, u / WANDER.tooth + key) - 0.5)
    const across = this.wide - near + rough
    let out = Math.min(near, across >= near ? across : Math.max(across, this.round({ u, v }, across - rough) + rough))
    for (const isle of this.isles) {
      out = Math.min(out, this.shore(isle, { u, v }))
    }
    return out
  }

  /* The same for every cell of a ground, row by row. It is dear: a bake asks for it once. */
  everywhere(w: number, h: number): Float32Array {
    const inside = new Float32Array(w * h)
    for (let col = 0; col < w; col++) {
      const brink = this.brink(this.at({ col, row: 0 }).u)
      for (let row = 0; row < h; row++) {
        inside[row * w + col] = this.inside(this.at({ col, row }), brink)
      }
    }
    return inside
  }

  /* How far inside the bay; -Infinity where that cannot be more than `least`. */
  private round({ u, v }: Out, least: number): number {
    const { noise, key, bay, lump } = this
    const far = Math.hypot(u - lump.u, v - lump.v)
    if (bay * (CLEFT.opens + CLEFT.uneven / 2) - far <= least) {
      return -Infinity
    }
    const away = Math.atan2(v - lump.v, u - lump.u)
    return bay * (CLEFT.opens + CLEFT.uneven * (noise.fbm(Math.cos(away) * WANDER.turns + 30, Math.sin(away) * WANDER.turns + key) - 0.5)) - far
  }

  /* Whether a stone may lie there: not over the brink, on no island, and in no one's way. */
  free(cell: Cell, r: number): boolean {
    const at = this.at(cell)
    return this.inside(at) < -(r * 2 + STONE_FREE.brink) && this.isles.every((o) => Math.hypot(at.u - o.u, at.v - o.v) > o.r * ISLE.clear) && this.trail.every((o) => Math.hypot(cell.col - o.col, cell.row - o.row) > r + STONE_FREE.prints)
  }

  private shore({ u, v, r }: Isle, at: Out): number {
    const d = Math.hypot(at.u - u, at.v - v)
    if (d > r * 2 + DRY) {
      return d - r
    }
    const a = Math.atan2(at.v - v, at.u - u)
    return d - r * (1 + ISLE.ragged * 2 * (this.noise.at(Math.cos(a) * ISLE.turns + u, Math.sin(a) * ISLE.turns + v) - 0.5))
  }
}
