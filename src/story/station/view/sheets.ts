import { BAYER, packed, smooth } from '../../base/math'
import { Screen } from '../../base/screen'
import { layFrame, layShell, layTrim } from '../look/hull'
import { shine } from '../look/lights'
import { LAMP, SHEET } from '../look/look.constants'
import { Plate } from '../look/plate'
import { layRooms } from '../look/rooms'
import { DARK, MOUTH } from './view.constants'

const { left: LEFT, top: TOP, w: W, h: H } = SHEET
const UNSEEN = packed(DARK.unseen[0], DARK.unseen[1], DARK.unseen[2])

/* The far ends of the rooms are the hardest to make out. */
const roomDark = (x: number): number => DARK.rooms + (DARK.ends - DARK.rooms) * Math.max(1 - smooth(-30, 6, x), smooth(196, 222, x))

function lampOn(p: Plate, a: number, r: number): Uint32Array {
  const s = new Screen()
  s.size(W, H, false)
  s.px32.set(p.lit)
  shine(s, p, -LEFT, -TOP, { x: MOUTH.x, y: MOUTH.y, z: MOUTH.z, r, c: LAMP.c, a })
  return s.px32
}

/* The station as it is painted once: with its wall closed, and open. */
export class Sheets {
  readonly hull = new Plate()
  readonly rooms = new Plate()
  /* Where the light of the helmet has fallen inside. */
  readonly seen = new Uint8Array(W * H)
  private shut: Uint32Array = new Uint32Array(0)
  private open: Uint32Array = new Uint32Array(0)
  ready = false

  /* With its wall closed, and the lamp on it. */
  get closed(): Uint32Array {
    return this.shut
  }

  /* `f` how far the wall is open, 0 to 1: it goes grain by grain. */
  lay(s: Screen, X: number, Y: number, f: number): void {
    const { shut, open, seen } = this
    const room = this.rooms.there
    const [x0, x1] = [Math.max(0, X + LEFT), Math.min(s.w, X + LEFT + W)]
    for (let j = Math.max(0, Y + TOP); j < Math.min(s.h, Y + TOP + H); j++) {
      let o = (j - Y - TOP) * W + x0 - X - LEFT
      let t = j * s.w + x0
      const row = ((j - Y) & 3) * 4
      for (let i = x0; i < x1; i++, o++, t++) {
        const inner = f >= 1 || (f > 0 && BAYER[row + ((i - X) & 3)] < f)
        const c = !inner ? shut[o] : room[o] === 1 && seen[o] === 0 ? UNSEEN : open[o]
        if (c !== 0) {
          s.px32[t] = c
        }
      }
    }
  }

  /* A little at a time, for it is much to paint. */
  *make(sun: { x: number; y: number }): Generator<void> {
    const { hull, rooms } = this
    const frame = new Plate()
    yield
    yield* layFrame(frame)
    hull.like(frame)
    yield* layShell(hull)
    layTrim(hull)
    yield* layRooms(rooms)
    yield* frame.baking({ sunny: 1, dark: () => DARK.hull, sun })
    yield* hull.baking({ sunny: 1, dark: () => DARK.hull, sun })
    yield* rooms.baking({ sunny: 0, dark: roomDark })
    this.shut = lampOn(hull, MOUTH.hull, LAMP.r)
    yield
    this.open = lampOn(frame, MOUTH.open, LAMP.r)
    yield
    this.within(lampOn(rooms, MOUTH.room, MOUTH.roomR))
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
