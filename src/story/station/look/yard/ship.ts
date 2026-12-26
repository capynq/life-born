import { clamp, hash, type RGB } from '../../../base/math'
import { HULL } from '../../plans/yard.constants'
import { bayOf, girth, roundOf, seat, type Hull } from '../../yard/growth'
import { ROWS, WITHIN } from '../../yard/growth.constants'
import { FRAME } from '../look.constants'
import type { Plate } from '../plate'
import { shadeOf } from '../shapes'
import { ballIn, barIn, drumIn } from './clip'
import { DARKS, HATCH, PIPE, WHITE, type Dyes } from './inks'
import { cleanOf } from './skin'

/* How she looks: how far she is, whose colours she has, and their sign, row by row. */
export interface ShipLook { hull: Hull; dyes: Dyes; sign: readonly string[] }

const { x0, x1, y: mid, rib: RIB } = HULL
/* Their sign on her side: where it begins, and how many cells one of its own is. */
const SIGN = { x: 770, y: mid - 40, px: 9 } as const
const LONG = { far: [-0.9, -0.45, 0, 0.45, 0.9], near: [-1.5, -1.15, -0.72, -0.24, 0.24, 0.72, 1.15] } as const
const TANK = { at: [860, 1010, 1160], r: [74, 86, 86], long: 104 } as const
/* Her bells: how far from her axis, and how large. */
const BELLS = [[-84, 0.72], [84, 0.72], [0, 1]] as const

const endOf = ({ bays }: Hull): number => x0 + bays * RIB

/* A rib from her back to her keel; `far` those behind. */
function hoop(p: Plate, x: number, far: boolean): void {
  const r = girth(x) - (far ? 3 : 0)
  const { left, w } = p.box
  if (r < 6 || x + 26 < left || x - 26 > left + w) {
    return
  }
  const wide = far ? 4 : 6
  for (let a = -1.571; a < 1.571; a += 0.7 / r) {
    const [q, c] = [Math.sin(a), Math.cos(a)]
    for (let e = 0; e < wide; e++) {
      if (far) {
        p.put(x - c * 15 + e, mid + q * r, DARKS[1], 0.3, -q, 0.5)
      } else {
        p.put(x + c * 17 + e, mid + q * r, FRAME[e < 1 || e > 4 ? 1 : 3], (e - 2.5) * 0.3, q, 0.7 * c + 0.2)
      }
    }
  }
}

function* across(p: Plate, a: number, b: number): Generator<number> {
  for (let x = Math.max(a, p.box.left - 20); x < Math.min(b, p.box.left + p.box.w + 20); x++) {
    yield x
  }
}

function bones(p: Plate, end: number, far: boolean): void {
  for (let x = x0 + RIB * (far ? 3 : 1); x <= Math.min(end, x1 - 1); x += RIB) {
    hoop(p, x, far)
  }
  for (const v of far ? LONG.far : LONG.near) {
    for (const x of across(p, x0 + (far ? 120 : 50), end - 2)) {
      for (let e = 0; e < (far ? 3 : 4); e++) {
        if (far) {
          p.put(x - 12, mid + Math.sin(v * 1.4) * girth(x) * 0.93 + e, DARKS[1], 0, -0.4, 0.5)
        } else {
          p.put(x + Math.cos(v) * 17, mid + Math.sin(v) * girth(x) + e, FRAME[2], 0, Math.sin(v) + (e - 1.5) * 0.3, Math.cos(v))
        }
      }
    }
  }
}

/* Her keel, her tanks, her machine and the bells behind it. */
function within(p: Plate, { hull: { grown }, dyes }: ShipLook): void {
  barIn(p, x0 + 60, mid, x1 + 26, mid, 15, FRAME[1])
  for (let x = x0 + 90; x < x1 + 20; x += 31) {
    barIn(p, x, mid - 8, x, mid + 8, 4, FRAME[2])
  }
  for (const [n, x] of TANK.at.entries()) {
    if (grown > WITHIN.tanks[n]) {
      const skin = cleanOf({ wide: 26, r: TANK.r[n], salt: 60 + x, mid, band: dyes.mid })
      drumIn(p, x, x + TANK.long, mid, TANK.r[n], TANK.r[n], (i, j) => (i - x < 4 || i - x > TANK.long - 5 ? FRAME[2] : skin(i, j)))
    }
  }
  if (grown > WITHIN.engine) {
    drumIn(p, 1330, 1452, mid, 54, 92, (i, j) => (i % 20 < 3 ? FRAME[0] : shadeOf([dyes.deep, dyes.mid], Math.floor((j + 300) / 14), 9, 0)))
  }
  if (grown > WITHIN.bells) {
    BELLS.forEach(([dy, k]) => bell(p, mid + dy, k))
  }
}

function bell(p: Plate, y: number, k: number): void {
  for (let i = 0; i < 118; i++) {
    const r = (26 + 40 * Math.sqrt(i / 118)) * k
    const x = x1 - 18 + i * k
    if (x < p.box.left || x > p.box.left + p.box.w) {
      continue
    }
    for (let j = -r; j <= r; j++) {
      const v = j / r
      p.put(x, y + j, i > 112 ? FRAME[3] : i % 23 < 2 ? FRAME[1] : PIPE[0], -0.35, v, Math.sqrt(1 - v * v))
    }
  }
}

/* The colour of a cell of her skin: white plates, a nose and a belt in the people's colour, and their sign. */
function skinAt({ dyes, sign }: ShipLook, x: number, y: number, v: number, s: number): RGB {
  const t = (x - x0) / (x1 - x0)
  const c = sign[Math.floor((y - SIGN.y) / SIGN.px)]?.[Math.floor((x - SIGN.x) / SIGN.px)] ?? '.'
  if (c !== '.') {
    return c === 'o' || c === '+' ? dyes.pale : dyes.mid
  }
  return t < 0.075 || t > 0.94 || (v > 0.5 && v < 0.62) ? dyes.mid : shadeOf(WHITE, s, 5)
}

function plates(p: Plate, look: ShipLook, lone: number | null): void {
  const { left, top, w, h } = p.box
  for (let x = Math.max(x0, left); x < Math.min(x1, left + w); x++) {
    const r = girth(x)
    const bay = bayOf(x)
    const tilt = (girth(x - 2) - girth(x + 2)) / 4
    for (let y = Math.max(Math.ceil(mid - r), top); y < Math.min(mid + r, top + h); y++) {
      const v = clamp((y - mid + 0.5) / r, -1, 1)
      const angle = Math.asin(v)
      const at = roundOf(angle, bay)
      const s = seat(bay, Math.floor(at))
      if (lone === null ? !look.hull.on.has(s) : s !== lone) {
        continue
      }
      const c = skinAt(look, x, y, v, s)
      const along = (x - x0) % RIB
      const seam = along < 1 || (at > ROWS.back && ((at % 1) * r * Math.max(0.2, Math.cos(angle))) / ROWS.per < 1.1)
      const by = seam ? 0.5 : along === 4 && y % 9 === 0 ? 0.72 : 1
      p.put(x, y, [c[0] * by, c[1] * by, c[2] * by], tilt, v, Math.sqrt(1 - v * v))
    }
  }
}

/* One plate alone, as it hangs in the crane or goes with him. */
export const layLone = (p: Plate, look: ShipLook, s: number): void => plates(p, look, s)

/* The ship on the slip: her keel, what is within, her ribs from the nose on, and the plates that are on. */
export function* layShip(p: Plate, look: ShipLook): Generator<void> {
  const end = endOf(look.hull)
  bones(p, end, true)
  within(p, look)
  yield
  bones(p, end, false)
  yield
  plates(p, look, null)
  if (look.hull.grown > WITHIN.eye) {
    ballIn(p, x0 + 150, mid - 30, 27, () => FRAME[1])
    ballIn(p, x0 + 150, mid - 30, 22, () => HATCH)
  }
}

/* Her windows, a warm row over the belt, each once its plate is on. */
export function panesOf({ on }: Hull): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (let n = 0; n < 34; n++) {
    for (const dy of [58, 78]) {
      const x = x0 + 330 + n * 17
      const s = seat(bayOf(x), Math.floor(roundOf(Math.asin(dy / girth(x)), bayOf(x))))
      if (on.has(s) && hash(n * 3 + dy, 4) > 0.3) {
        out.push({ x, y: mid + dy })
      }
    }
  }
  return out
}
