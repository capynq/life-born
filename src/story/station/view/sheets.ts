import { BAYER, packed } from '../../base/math'
import { Screen } from '../../base/screen'
import { learns, shine } from '../look/lights'
import { LAMP } from '../look/look.constants'
import { Plate, type Frame } from '../look/plate'
import type { Plan, StillPlan } from '../plans/plan'
import { DARK, MOUTH } from './view.constants'

const UNSEEN = packed(DARK.unseen[0], DARK.unseen[1], DARK.unseen[2])

/* So many rows of it are lit in one step. */
const ROWS = 40

function* lampOn(p: Plate, { x, y }: Plan['lamp'], a: number, r: number): Generator<void, Uint32Array> {
  const { left, top, w, h } = p.box
  const lit = p.lit.slice()
  yield* learns(r)
  for (let from = 0; from < h; from += ROWS) {
    const s = new Screen()
    s.size(w, Math.min(ROWS, h - from), false)
    s.px32.set(p.lit.subarray(from * w, from * w + s.px32.length))
    shine(s, p, -left, -top - from, { x, y, z: MOUTH.z, r, c: LAMP.c, a })
    lit.set(s.px32, from * w)
    yield
  }
  return lit
}

/* What every station is laid down from, however it is painted. */
export interface Laid {
  readonly plan: Plan
  readonly hull: Plate
  readonly rooms: Plate
  readonly seen: Uint8Array
  readonly closed: Uint32Array
  readonly ready: boolean
  /* With its wall open, of one that has rooms to go into. */
  readonly opened?: Uint32Array
  lay(s: Screen, X: number, Y: number, f: number): void
  make(sun: { x: number; y: number }): Generator<void>
}

/* All the cells it is laid down from: with its wall closed and open, which of those are rooms, and what was seen of them. */
export interface Cells { box: Frame; shut: Uint32Array; open: Uint32Array; seen: Uint8Array; room: Uint8Array }

/* `f` how far the wall is open, 0 to 1: it goes grain by grain. */
export function layOpen(s: Screen, X: number, Y: number, f: number, { box, shut, open, seen, room }: Cells): void {
  const [L, T] = [X + box.left, Y + box.top]
  const { px32, w, h } = s
  const [x0, x1] = [Math.max(0, L), Math.min(w, L + box.w)]
  const all = f >= 1
  for (let j = Math.max(0, T); j < Math.min(h, T + box.h); j++) {
    let o = (j - T) * box.w + x0 - L
    let t = j * w + x0
    if (all) {
      for (const end = o + x1 - x0; o < end; o++, t++) {
        const c = open[o]
        if (c !== 0) {
          px32[t] = room[o] === 1 && seen[o] === 0 ? UNSEEN : c
        }
      }
      continue
    }
    const row = ((j - Y) & 3) * 4
    for (let i = x0; i < x1; i++, o++, t++) {
      const inner = f > 0 && BAYER[row + ((i - X) & 3)] < f
      const c = !inner ? shut[o] : room[o] === 1 && seen[o] === 0 ? UNSEEN : open[o]
      if (c !== 0) {
        px32[t] = c
      }
    }
  }
}

/* The station as it is painted once: with its wall closed, and open. */
export class Sheets implements Laid {
  readonly hull: Plate
  readonly rooms: Plate
  /* Where the light of the helmet has fallen inside. */
  readonly seen: Uint8Array
  private shut: Uint32Array = new Uint32Array(0)
  private open: Uint32Array = new Uint32Array(0)
  ready = false

  constructor(readonly plan: StillPlan) {
    this.hull = new Plate(plan.box)
    this.rooms = new Plate(plan.box)
    this.seen = new Uint8Array(plan.box.w * plan.box.h)
  }

  /* With its wall closed, and the lamp on it. */
  get closed(): Uint32Array {
    return this.shut
  }

  /* With its wall open. */
  get opened(): Uint32Array {
    return this.open
  }

  lay(s: Screen, X: number, Y: number, f: number): void {
    layOpen(s, X, Y, f, { box: this.plan.box, shut: this.shut, open: this.open, seen: this.seen, room: this.rooms.there })
  }

  /* A little at a time, for it is much to paint. */
  *make(sun: { x: number; y: number }): Generator<void> {
    const { hull, rooms, plan: { box, lays, lamp, dark } } = this
    const frame = new Plate(box)
    yield
    yield* lays.frame(frame)
    hull.like(frame)
    yield* lays.shell(hull)
    lays.trim(hull)
    yield* lays.rooms(rooms)
    yield* frame.baking({ sunny: 1, dark: () => DARK.hull, sun })
    yield* hull.baking({ sunny: 1, dark: () => DARK.hull, sun })
    yield* rooms.baking({ sunny: 0, dark })
    this.shut = yield* lampOn(hull, lamp, MOUTH.hull, LAMP.r)
    this.open = yield* lampOn(frame, lamp, MOUTH.open, LAMP.r)
    this.within(yield* lampOn(rooms, lamp, MOUTH.room, MOUTH.roomR))
    this.ready = true
  }

  /* The rooms lie over the frame, and one sees at first what the lamp at the mouth falls on. */
  private within(lit: Uint32Array): void {
    const { rooms, open, seen } = this
    for (let o = 0; o < lit.length; o++) {
      if (rooms.there[o] === 1) {
        open[o] = lit[o]
        seen[o] = lit[o] === rooms.lit[o] ? 0 : 1
      }
    }
  }
}
