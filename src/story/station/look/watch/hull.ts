import { hash, type RGB } from '../../../base/math'
import { DOCK } from '../../plans/watch.constants'
import { BRASS, FRAME, PLATE } from '../look.constants'
import { claws, mouth, porthole, rail, sail, skinOf, whole } from '../parts'
import type { Plate } from '../plate'
import { ball, bar, cord, drum, lumps } from '../shapes'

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

const foot = 172

function spread(p: Plate): void {
  sail(p, { x: foot - 64, y: -98, a: [0.97, 0.2], b: [0.13, -0.98], wide: 63, high: 91, salt: 4, lost: 0.12 })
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

/* What hangs under the drum: a fin that once shed her heat, bottles in a row, a whip that listened. */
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
  for (const part of [spread, broken, tanks, ear]) {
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
  claws(p, DOCK.x, DOCK.sole)
  belly(p)
}

export function layTrim(p: Plate): void {
  rail(p, 10, 230, -64)
  rail(p, -52, -6, -40)
  mouth(p, -76, -58, -24)
}
