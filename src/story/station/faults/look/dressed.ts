import { Screen } from '../../../base/screen'
import { shine, type Lamp } from '../../look/lights'
import { LAMP } from '../../look/look.constants'
import { Plate } from '../../look/plate'
import type { Box, Plan } from '../../plans/plan'
import { layOpen, type Cells, type Laid } from '../../view/sheets'
import { MOUTH } from '../../view/view.constants'

/* A dead station as it is laid down: the same sheets, and on their own copy of its rooms all that is wrong, and the light that has come back. What is once there costs no picture anything. */
export class Dressed implements Laid {
  private own: { rooms: Plate; cells: Cells } | null = null

  constructor(private readonly base: Laid, readonly plan: Plan) {}

  get hull(): Plate {
    return this.base.hull
  }
  get rooms(): Plate {
    return this.own?.rooms ?? this.base.rooms
  }
  get seen(): Uint8Array {
    return this.base.seen
  }
  get closed(): Uint32Array {
    return this.base.closed
  }
  get ready(): boolean {
    return this.base.ready
  }

  make(sun: { x: number; y: number }): Generator<void> {
    return this.base.make(sun)
  }

  lay(s: Screen, X: number, Y: number, f: number): void {
    if (this.own === null) {
      this.base.lay(s, X, Y, f)
    } else {
      layOpen(s, X, Y, f, this.own.cells)
    }
  }

  /* It has its own rooms from now on. False when the first ones are not painted yet, or it has them already. */
  dress(): boolean {
    const { base: { opened, rooms: first, closed, seen, ready, plan: { box } } } = this
    if (!ready || opened === undefined || this.own !== null) {
      return false
    }
    const rooms = new Plate(box)
    rooms.like(first)
    rooms.lit.set(first.lit)
    this.own = { rooms, cells: { box, shut: closed, open: opened.slice(), seen, room: first.there.slice() } }
    return true
  }

  /* A piece of a wall as it is now: as it was at first, and what `lays` puts on it. */
  again(at: Box, lays: (p: Plate) => void, lamps: readonly Lamp[]): void {
    const { own, base: { rooms: first } } = this
    if (own === null) {
      return
    }
    const p = new Plate({ left: at.x0, top: at.y0, w: at.x1 - at.x0, h: at.y1 - at.y0 })
    for (let y = at.y0; y < at.y1; y++) {
      for (let x = at.x0; x < at.x1; x++) {
        const [from, to] = [first.at(x, y), p.at(x, y)]
        p.there[to] = first.there[from]
        for (let k = 0; k < 3; k++) {
          p.ink[to * 3 + k] = first.ink[from * 3 + k]
          p.lean[to * 3 + k] = first.lean[from * 3 + k]
        }
      }
    }
    lays(p)
    p.bake({ sunny: 0, dark: this.plan.dark })
    own.rooms.take(p)
    this.light(at, lamps, false)
  }

  /* What the lamps of a room fall on, laid down once. `lives`: from now on one sees all of it, and not only where his own lamp has been. */
  light({ x0, y0, x1, y1 }: Box, lamps: readonly Lamp[], lives: boolean): void {
    const { own, plan: { lamp } } = this
    if (own === null) {
      return
    }
    const { rooms, cells: { open, room } } = own
    const s = new Screen()
    s.size(x1 - x0, y1 - y0, false)
    for (let y = y0; y < y1; y++) {
      const o = rooms.at(x0, y)
      s.px32.set(rooms.lit.subarray(o, o + s.w), (y - y0) * s.w)
    }
    for (const l of [{ ...lamp, z: MOUTH.z, r: MOUTH.roomR, c: LAMP.c, a: MOUTH.room }, ...lamps]) {
      shine(s, rooms, -x0, -y0, l)
    }
    for (let k = 0; k < s.px32.length; k++) {
      const o = rooms.at(x0 + (k % s.w), y0 + Math.floor(k / s.w))
      if (rooms.there[o] === 1) {
        open[o] = s.px32[k]
        room[o] = lives ? 0 : room[o]
      }
    }
  }
}
