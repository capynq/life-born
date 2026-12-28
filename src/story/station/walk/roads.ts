import { WALK } from './walk.constants'
import { fly, gone, hold, walk, type Body } from './body'
import type { Solid } from './solid'
import { springOf, type Spring } from './leap'

const SIDE = 4
const FAR = 1e6
const DT = 0.03
const LONGEST = 300
/* From so deep under him he can come up at one leap. */
const DEEP = 140
const POWERS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7] as const
const WAYS = [0, 0.25, 0.5, 0.75, 1, 1.25].flatMap((k) => (k === 0 ? [0] : [-k, k]))
/* What a leap costs against going there on foot, in cells, and what one costs that strikes a wall or a frame on its way. */
const COST = { leap: 14, power: 30, strikes: 40, better: 5, walk: 0.2 } as const

/* The next thing to do on the way to a place. */
export type Move = { kind: 'walk'; x: number } | { kind: 'leap'; spring: Spring; push: number; from: number }

interface Spot {
  x: number
  y: number
  fell: boolean
}

interface Best {
  move: Move | null
  rest: number
}

/* How far it is to a place from everywhere, round what is hard. */
export class Roads {
  private readonly w: number
  private readonly h: number
  private readonly far: Float32Array
  private readonly queue: Int32Array
  private readonly open: Uint8Array
  /* Whether there is ground not too deep under it. */
  private readonly over: Uint8Array
  /* The leap tried last struck something. */
  private struck = false
  private readonly try: Body = { mode: 'air', x: 0, y: 0, vx: 0, vy: 0, edge: NaN, side: 1 }
  /* Where the soles are to be in the end. */
  x = 0
  y = 0

  constructor(private readonly on: Solid) {
    const { left, w, h } = on.plan.box
    this.w = Math.ceil(w / SIDE)
    this.h = Math.ceil(h / SIDE)
    const n = this.w * this.h
    this.far = new Float32Array(n).fill(FAR)
    this.queue = new Int32Array(n)
    this.open = new Uint8Array(n)
    this.over = new Uint8Array(n)
    this.renew(left, left + w)
  }

  /* What stands otherwise between two columns. */
  renew(x0: number, x1: number): void {
    const { on, on: { plan: { box: { left, top } } } } = this
    const to = Math.min(this.w, Math.ceil((x1 - left) / SIDE) + 1)
    for (let i = Math.max(0, Math.floor((x0 - left) / SIDE) - 1); i < to; i++) {
      let deep = Infinity
      for (let j = this.h - 1; j >= 0; j--) {
        const full = on.blocks(i * SIDE, j * SIDE)
        /* Down a shaft he sinks unhurt, however deep it is. */
        deep = full || on.inShaft(i * SIDE + left, j * SIDE + top) ? 0 : deep + SIDE
        this.open[j * this.w + i] = full ? 0 : 1
        this.over[j * this.w + i] = deep <= DEEP ? 1 : 0
      }
    }
  }

  private cellOf(x: number, y: number): number {
    const { left, top } = this.on.plan.box
    const i = Math.floor((x - left) / SIDE)
    const j = Math.floor((y - top) / SIDE)
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i
  }

  /* Goes over from cell to cell, nearest first; `grounded`: only where a leap would find ground again. */
  toward(x: number, y: number, grounded = false): void {
    this.x = x
    this.y = y
    const { far, queue, open, over, w, h } = this
    far.fill(FAR)
    const at = this.cellOf(x, y - 8)
    if (at < 0) {
      return
    }
    far[at] = 0
    queue[0] = at
    let last = 1
    for (let first = 0; first < last; first++) {
      const k = queue[first]
      const i = k % w
      for (const q of [i > 0 ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w]) {
        if (q >= 0 && q < w * h && open[q] === 1 && far[q] === FAR && (!grounded || over[q] === 1)) {
          far[q] = far[k] + SIDE
          queue[last++] = q
        }
      }
    }
  }

  /* Whether one gets there from here at all, as `toward` went. */
  meets({ x, y }: { x: number; y: number }): boolean {
    const k = this.cellOf(x, y - 8)
    return k >= 0 && this.far[k] < FAR
  }

  farFrom(x: number, y: number): number {
    const near = Math.abs(x - this.x) + Math.abs(y - this.y)
    const k = this.cellOf(x, y - 8)
    const far = k < 0 ? FAR : this.far[k]
    return near < 24 && far < near + SIDE * 3 ? near : Math.max(far, near * 0.7)
  }

  private set(x: number, y: number): Body {
    return Object.assign(this.try, { mode: 'stand', x, y, vx: 0, vy: 0, edge: NaN })
  }

  /* The places he can walk to from here, a few cells apart, and those on the way down from a sill. */
  private strolls(b: Body, way: number): Spot[] {
    const out: Spot[] = []
    const t = this.set(b.x, b.y)
    let mark = t.x
    for (let k = 0; k < 400; k++) {
      const was = t.x
      if (t.mode === 'stand') {
        t.vx = way * WALK.pace
        walk(this.on, t, way, DT)
        if (t.x === was) {
          break
        }
      } else if (fly(this.on, t, 0, DT) !== null || t.mode !== 'air') {
        out.push({ x: t.x, y: t.y, fell: true })
        break
      }
      if (t.mode === 'stand' && Math.abs(t.x - mark) >= 12) {
        mark = t.x
        out.push({ x: t.x, y: t.y, fell: false })
      }
    }
    if (t.mode === 'stand') {
      out.push({ x: t.x, y: t.y, fell: false })
    }
    return out
  }

  /* Where a leap ends, or null if it ends nowhere. */
  private lands(x: number, y: number, s: Spring, push: number): Body | null {
    const t = this.set(x, y)
    Object.assign(t, { mode: 'air', vx: s.vx, vy: s.vy })
    this.struck = false
    for (let k = 0; k < LONGEST; k++) {
      const { vx } = t
      if (t.mode === 'mast' || gone(this.on, t)) {
        return t.mode === 'mast' && this.on.byMast(this.x, this.y) ? t : null
      }
      if (t.mode === 'hold') {
        hold(this.on, t, 1, DT)
      } else if (t.mode === 'stand' || fly(this.on, t, push, DT) !== null) {
        return t
      }
      this.struck ||= t.mode === 'air' && t.vx * vx < 0 && push === 0
    }
    return null
  }

  /* What brings him nearest: a walk, or a leap from somewhere along it. Null when he is as near as he gets. It is thought out bit by bit, one way to leap at a time. */
  *think(b: Body): Generator<undefined, Move | null, undefined> {
    const here = this.farFrom(b.x, b.y)
    if (here < 3) {
      return null
    }
    const spots = [{ x: b.x, y: b.y, fell: false }, ...this.strolls(b, -1), ...this.strolls(b, 1)]
    if (spots.some((p) => Math.abs(p.y - this.y) < 6 && Math.abs(p.x - this.x) < 13)) {
      return { kind: 'walk', x: this.x }
    }
    const best: Best = { move: null, rest: here - COST.better }
    for (const p of spots) {
      const rest = this.farFrom(p.x, p.y) + Math.abs(p.x - b.x) * COST.walk
      if (rest < best.rest) {
        best.rest = rest
        best.move = { kind: 'walk', x: p.x + (p.fell ? Math.sign(p.x - b.x) * 2 : 0) }
      }
    }
    for (const p of spots) {
      for (const lean of p.fell ? [] : WAYS) {
        this.weigh(p, lean, Math.abs(p.x - b.x) * COST.walk, best)
        yield
      }
    }
    return best.move
  }

  /* All leaps one way from a place, each as good as the one a little harder or softer. */
  private weigh(p: Spot, lean: number, walked: number, best: Best): void {
    const push = lean === 0 ? Math.sign(this.x - p.x) : 0
    let last = FAR
    for (let k = 0; k < POWERS.length; k++) {
      const end = this.lands(p.x, p.y, springOf(POWERS[k], lean), push)
      const rest = end === null ? FAR : this.farFrom(end.x, end.y) + COST.leap + POWERS[k] * COST.power + (this.struck ? COST.strikes : 0) + walked
      const sure = Math.max(rest, last)
      last = rest
      if (sure < best.rest) {
        const spring = springOf((POWERS[k] + POWERS[k - 1]) / 2, lean)
        const cost = sure + (this.lands(p.x, p.y, spring, push) !== null && !this.struck ? 0 : COST.strikes)
        if (cost < best.rest) {
          best.rest = cost
          best.move = { kind: 'leap', spring, push, from: p.x }
        }
      }
    }
  }
}

/* Where he would stand if one points at a place: the floor under it, in a room, or the hull's upper side when that is what one sees there. */
export function standAt(on: Solid, x: number, y: number, isIn: boolean): { x: number; y: number } | null {
  let from = on.plan.back?.(x, y) ?? y
  if (on.hard(x, y) || (on.within(x, y) && !isIn && !on.atMouth(x, y))) {
    while (from > on.plan.box.top && (on.hard(x, from) || on.within(x, from))) {
      from--
    }
  }
  const floor = on.floorUnder(x, from, 400)
  return floor === null || !on.free(x, floor) ? near(on, x, floor) : { x, y: floor }
}

function near(on: Solid, x: number, floor: number | null): { x: number; y: number } | null {
  for (let k = 1; floor !== null && k < 12; k++) {
    for (const side of [-k, k]) {
      const f = on.floorUnder(x + side, floor - 6, 12)
      if (f !== null && on.free(x + side, f)) {
        return { x: x + side, y: f }
      }
    }
  }
  return null
}
