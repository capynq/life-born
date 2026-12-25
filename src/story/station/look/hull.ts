import { clamp, hash, type RGB } from '../../base/math'
import { BRASS, EDGE, FRAME, PANE, PLATE, RAIL, SEAM, STAINED } from './look.constants'
import type { Plate } from './plate'
import { ball, bar, cord, drum, flat, lumps, shadeOf } from './shapes'

type Torn = (x: number, y: number) => boolean

/* The skin of a round body of radius `r` about the row `mid`: hoops of plates, whose seams run round it, some of another make, and pits of an age beyond counting. */
function skinOf(wide: number, r: number, salt: number, torn: Torn, mid = 0) {
  return (x: number, y: number): RGB | null => {
    if (torn(x, y)) {
      return null
    }
    const round = (Math.asin(clamp((y - mid + 0.5) / r, -1, 1)) + 2) * 2.6
    const hoop = Math.floor((x + 600) / wide)
    const at = round + hash(hoop, salt + 7) * 0.8
    const n = Math.floor(at) * 57 + hoop
    const c = hash(n, salt) > 0.84 || lumps(x, y, 12, salt + 3) > 0.76 ? shadeOf(STAINED, n, salt + 1) : shadeOf(PLATE, n, salt + 1)
    const step = 2.6 / (r * Math.max(0.2, Math.sqrt(1 - clamp((y - mid) / r, -0.98, 0.98) ** 2)))
    if ((x + 600) % wide < 1 || at % 1 < step) {
      return [c[0] * 0.42, c[1] * 0.42, c[2] * 0.48]
    }
    if ((x + 600) % wide < 3 && Math.floor(at * 9) % 3 === 0 && (at * 9) % 1 < 0.3) {
      return [c[0] * 0.6, c[1] * 0.6, c[2] * 0.65]
    }
    return hash(x * 7 + y * 1511, salt) > 0.99 ? FRAME[1] : c
  }
}

const whole = (): boolean => false

/* So many columns of the great drum are laid in one step. */
const SLICE = 30

/* The beam she hangs on: two bars with struts between, and two more behind them. */
function truss(p: Plate, x0: number, x1: number, ends: readonly [number, number]): void {
  for (const [dx, dy, c] of [[5, -4, FRAME[0]], [0, 0, FRAME[2]]] as const) {
    for (let x = x0 + 4; x + 22 <= x1; x += 22) {
      bar(p, x + dx, -9 + dy, x + 11 + dx, 11 + dy, 2, FRAME[dx === 0 ? 1 : 0])
      bar(p, x + 11 + dx, 11 + dy, x + 22 + dx, -9 + dy, 2, FRAME[dx === 0 ? 1 : 0])
    }
    bar(p, x0 + dx, -10 + dy, x1 + ends[0] + dx, -10 + dy, 4, c)
    bar(p, x0 + dx, 12 + dy, x1 + ends[1] + dx, 12 + dy, 4, c)
  }
}

/* A round window: a rim, and glass one cannot see through. */
function porthole(p: Plate, x: number, y: number, r: number): void {
  ball(p, x, y, r + 2, () => FRAME[2])
  ball(p, x, y, r, (i, j) => (hash(Math.floor((i + j) / 3), 5) > 0.86 ? PANE[2] : [8, 12, 26]))
}

/* One sail of cells on a frame, seen aslant. (`a`, `b`) runs over it, from its foot up. */
interface Sail { x: number; y: number; a: readonly [number, number]; b: readonly [number, number]; wide: number; high: number; salt: number; lost: number }

function sail(p: Plate, q: Sail): void {
  const cross = q.a[0] * q.b[1] - q.a[1] * q.b[0]
  const reach = q.wide + q.high
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      const a = (i * q.b[1] - j * q.b[0]) / cross
      const b = (j * q.a[0] - i * q.a[1]) / cross
      if (a < 0 || b < 0 || a >= q.wide || b >= q.high) {
        continue
      }
      const m = Math.floor(a / 7)
      const n = Math.floor(b / 6)
      const frame = a < 1 || b < 1 || a > q.wide - 1.2 || b > q.high - 1.2 || b % 30 < 1
      const gone = hash(Math.floor(a / 21) * 3 + Math.floor(b / 30) * 41, q.salt) < q.lost || hash(m * 7 + n * 131, q.salt + 1) < q.lost * 0.5
      if (frame) {
        p.put(q.x + i, q.y + j, FRAME[3], 0.3, -0.5, 0.7)
      } else if (!gone) {
        const line = a % 7 < 1 || b % 6 < 1
        p.put(q.x + i, q.y + j, line ? PANE[0] : PANE[hash(m + n * 17, q.salt + 2) > 0.82 ? 3 : 2], 0.55, -0.35, 0.75)
      } else if (a % 21 < 1) {
        p.put(q.x + i, q.y + j, FRAME[1], 0.3, -0.5, 0.7)
      }
    }
  }
}

const foot = 172

function wing(p: Plate): void {
  sail(p, { x: foot - 64, y: -98, a: [0.97, 0.2], b: [0.13, -0.98], wide: 63, high: 91, salt: 4, lost: 0.12 })
}

function spread(p: Plate): void {
  sail(p, { x: foot + 8, y: -84, a: [0.97, 0.2], b: [0.13, -0.98], wide: 63, high: 46, salt: 9, lost: 0.3 })
  bar(p, foot, -56, foot + 17, -196, 4, FRAME[2])
  bar(p, foot + 10, -132, foot + 34, -150, 2, FRAME[2])
  bar(p, foot + 34, -150, foot + 38, -141, 1, FRAME[2])
}

/* What broke off has not gone far. */
function broken(p: Plate): void {
  sail(p, { x: foot + 62, y: -128, a: [0.8, -0.52], b: [-0.3, -0.72], wide: 42, high: 46, salt: 15, lost: 0.42 })
  /* The other one is only a stump. */
  bar(p, foot, 56, foot - 3, 84, 4, FRAME[2])
  bar(p, foot - 3, 84, foot - 14, 94, 2, FRAME[1])
}

/* An ear that still points somewhere. */
function ear(p: Plate): void {
  bar(p, 262, 0, 292, -26, 5, FRAME[1])
  const [cx, cy, c, n] = [304, -40, Math.cos(-0.7), Math.sin(-0.7)]
  for (let j = -52; j <= 52; j++) {
    for (let i = -52; i <= 52; i++) {
      const u = i * c + j * n
      const v = -i * n + j * c
      const bite = Math.hypot(u - 4, v - 46) < 17 + 4 * hash(Math.floor(v / 3), 2)
      const bowl = -14 * (1 - (v / 46) ** 2)
      if (Math.abs(v) < 46 && !bite) {
        const lip = 9 * Math.sqrt(1 - (v / 46) ** 2)
        if (u > bowl && u < lip) {
          const rib = Math.abs(((v + 460) % 15) - 7) < 0.6
          p.put(cx + i, cy + j, rib ? FRAME[1] : PLATE[u > lip - 2 ? 3 : 1], c * 0.5 + n * (v / 60), n * 0.5 - c * (v / 46) * 0.7, 0.7)
        }
      }
    }
  }
  bar(p, cx, cy, cx + 26, cy - 22, 2, FRAME[3])
  bar(p, cx + 26, cy - 22, cx + 30, cy - 12, 2, FRAME[2])
}

/* Two tanks under the beam; one burst long ago. */
function tanks(p: Plate): void {
  bar(p, -108, 12, -108, 26, 3, FRAME[1])
  ball(p, -108, 40, 21, skinOf(14, 21, 31, whole, 40))
  bar(p, -128, 40, -88, 40, 1, FRAME[0])
  bar(p, -84, 14, -76, 30, 2, FRAME[1])
}

/* It hangs with its neck up: round at both ends, one ring about it. */
function bottle(p: Plate, { x, y0, y1, r }: { x: number; y0: number; y1: number; r: number }, c: RGB): void {
  for (let y = y0 - r; y <= y1 + r; y++) {
    const end = y < y0 ? y - y0 : y > y1 ? y - y1 : 0
    for (let i = -r; i <= r; i++) {
      const d = (i * i + end * end) / (r * r)
      if (d <= 1) {
        p.put(x + i, y, y === y1 - 3 ? FRAME[1] : c, i / r, end / r, Math.sqrt(1 - d))
      }
    }
  }
}

/* What hangs under the drum: a fin that once shed her heat, bottles in a row, a whip that listened. */
function belly(p: Plate): void {
  for (let k = 0; k < 4; k++) {
    const x = 26 + k * 17
    bottle(p, { x, y0: 63, y1: 78, r: 7 }, k === 2 ? BRASS[2] : PLATE[2])
  }
  bar(p, 18, 66, 86, 66, 2, FRAME[1])
  for (let k = 0; k < 7; k++) {
    bar(p, 206 + k * 4, 56, 200 + k * 4, 96 - (k === 4 ? 16 : 0), 2, FRAME[k % 2 === 0 ? 2 : 1])
  }
  bar(p, 204, 62, 232, 62, 2, FRAME[1])
  bar(p, 90, -58, 84, -92, 1, FRAME[3])
  bar(p, 100, -58, 102, -78, 1, FRAME[2])
}

/* The clamp her tail stands in. */
function dock(p: Plate): void {
  flat(p, { x0: -302, y0: -17, x1: -222, y1: -12 }, (x) => ((x + 302) % 16 < 8 ? RAIL : FRAME[1]), 0, -0.7)
  for (const side of [-1, 1]) {
    bar(p, -262 + side * 37, -14, -262 + side * 40, -27, 3, FRAME[2])
    bar(p, -262 + side * 40, -27, -262 + side * 32, -33, 3, FRAME[3])
  }
}

/* A rail to hold on to, on small posts. */
function rail(p: Plate, x0: number, x1: number, y: number): void {
  for (let x = x0; x <= x1; x += 18) {
    bar(p, x, y, x, y + 5, 1, FRAME[2])
  }
  bar(p, x0, y, x1, y, 1, RAIL)
}

/* The mouth one goes in by, at the end of the beam. */
function mouth(p: Plate): void {
  drum(p, -76, -58, -24, 17, 17, (x) => (x < -73 ? RAIL : x % 6 === 0 ? SEAM : FRAME[2]))
  for (let j = -14; j <= 14; j++) {
    const half = 4.5 * Math.sqrt(1 - (j / 15) ** 2)
    for (let i = -half; i <= half; i++) {
      p.put(-75 + i, -24 + j, EDGE, 0, 0, 1)
    }
  }
}

/* What the front of the drums is made of; it goes when one is within. */
export function* layShell(p: Plate): Generator<void> {
  const torn = (x: number, y: number): boolean => Math.hypot((x - 82) / 24, (y - 30) / 15) + (lumps(x, y, 5, 9) - 0.5) * 0.7 < 1
  const skin = skinOf(29, 58, 3, whole)
  for (let x = 0; x < 240; x += SLICE) {
    drum(p, x, x + SLICE, 0, 58, 58, (i, j) => (torn(i, j) ? [7, 8, 14] : skin(i, j)))
    yield
  }
  for (let x = 58; x < 108; x += 12) {
    for (let y = 12; y < 48; y++) {
      if (torn(x, y)) {
        p.put(x, y, FRAME[1], -0.4, 0, 0.6)
        p.put(x + 1, y, FRAME[0], 0.5, 0, 0.6)
      }
    }
  }
  for (const x of [2, 118, 236]) {
    drum(p, x, x + 4, 0, 60, 60, () => FRAME[2])
  }
  drum(p, 240, 268, 0, 58, 24, skinOf(14, 58, 12, whole))
  yield
  drum(p, -60, 0, 0, 34, 34, skinOf(18, 34, 21, whole))
  drum(p, -60, -56, 0, 36, 36, () => FRAME[2])
  for (const x of [34, 150, 204]) {
    porthole(p, x, -12, 8)
  }
  porthole(p, -28, 4, 6)
}

/* All that stays when the wall opens. */
export function* layFrame(p: Plate): Generator<void> {
  for (const part of [wing, spread, broken, tanks, ear]) {
    part(p)
    yield
  }
  truss(p, -312, -196, [6, -9])
  truss(p, -134, -60, [0, 0])
  bar(p, -192, -10, -184, -15, 3, FRAME[2])
  bar(p, -134, -10, -143, -7, 3, FRAME[2])
  bar(p, -134, 12, -140, 17, 3, FRAME[2])
  cord(p, [[-198, 8], [-186, 20], [-172, 10], [-164, 24], [-150, 22], [-141, 14]], FRAME[1])
  cord(p, [[-190, -14], [-180, -26], [-170, -20], [-166, -30]], BRASS[2])
  dock(p)
  belly(p)
}

export function layTrim(p: Plate): void {
  rail(p, 10, 230, -64)
  rail(p, -52, -6, -40)
  mouth(p)
}
