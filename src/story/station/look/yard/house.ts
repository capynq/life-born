import type { RGB } from '../../../base/math'
import { BRIDGE, DECKS, DOCK, MAST, NOSE, SHAFT, SIGN, STEPS, TUBE, UNDER, UPWARD } from '../../plans/yard.constants'
import { EDGE, FRAME, RAIL, SEAM } from '../look.constants'
import { rail, sail } from '../parts'
import type { Plate } from '../plate'
import { shadeOf } from '../shapes'
import { ballIn, barIn, drumIn, flatIn, touches, towerIn, trussIn } from './clip'
import { GLASS, HATCH, NEW, type Dyes } from './inks'
import { cleanOf } from './skin'
import { GARDEN, HALL, PANES, TANKS } from './house.constants'

const STEEL = [FRAME[1], FRAME[2]] as const
const WARM: RGB = [255, 214, 140]

/* The decks, one over another, each round and closed at both ends. */
function decks(p: Plate, dyes: Dyes): void {
  for (const [n, { y, r, x0, x1 }] of DECKS.entries()) {
    const skin = (wide: number, salt: number): ReturnType<typeof cleanOf> => cleanOf({ wide, r, salt, mid: y, band: dyes.mid })
    drumIn(p, x0, x1, y, r, r, skin(29 - n * 2, 3 + n * 17))
    for (const x of [x0 + 2, SHAFT.x - 34, SHAFT.x + 30, x1 - 5]) {
      drumIn(p, x, x + 4, y, r + 2, r + 2, () => FRAME[2])
    }
    drumIn(p, x1, x1 + NOSE.len, y, r, r * NOSE.share, skin(9, 40 + n))
    if (n !== 2) {
      drumIn(p, x0 - NOSE.len, x0, y, r * NOSE.share, r, skin(9, 50 + n))
    }
  }
}

function sign(p: Plate, dyes: Dyes, rows: readonly string[]): void {
  if (!touches(p, SIGN.x, SIGN.y, SIGN.x, SIGN.y, 30)) {
    return
  }
  for (let j = -26; j < 28; j++) {
    const half = 24 - Math.max(0, j - 6) * 1.05
    for (let i = -Math.ceil(half); i <= half; i++) {
      const edge = Math.abs(i) > half - 2.4 || j < -23
      const c = rows[Math.floor((j + 21) / 4)]?.[Math.floor((i + 20) / 4)] ?? '.'
      p.put(SIGN.x + i, SIGN.y + j, edge ? dyes.pale : c !== '.' ? [236, 240, 246] : dyes.mid, 0, j / 60, 0.85)
    }
  }
}

/* The house of the yard: its shaft, its decks, its windows, the hall behind glass and the garden. */
export function* layHouse(p: Plate, dyes: Dyes, rows: readonly string[]): Generator<void> {
  const { x, r, top, foot } = SHAFT
  towerIn(p, x, top, foot, r, (_, y) => ((y + 900) % 12 < 2 ? FRAME[1] : shadeOf(NEW, Math.floor((y + 900) / 12), 5)))
  towerIn(p, x, top - 16, top + 8, r + 10, (_, y) => (y < top - 12 ? RAIL : dyes.mid))
  decks(p, dyes)
  yield
  for (const [i, j, q] of PANES) {
    ballIn(p, i, j, q + 2, () => FRAME[2])
    ballIn(p, i, j, q, () => HATCH)
  }
  ballIn(p, GARDEN.x, GARDEN.y, GARDEN.r + 5, () => FRAME[2])
  ballIn(p, GARDEN.x, GARDEN.y, GARDEN.r, () => [20, 34, 36])
  flatIn(p, HALL, (i, j) => ((i - HALL.x0) % 29 < 2 || (j - HALL.y0) % 28 < 2 ? FRAME[3] : GLASS))
  for (const [a, b, y] of [[30, 390, -282], [6, 170, -58], [250, 410, -58]] as const) {
    if (touches(p, a, y, b, y, 8)) {
      rail(p, a, b, y)
    }
  }
  sign(p, dyes, rows)
}

/* What stands about the house: sails, the mast, tanks under it, the bridges to the slip and the steps up its first post. */
export function* layAbout(p: Plate, dyes: Dyes): Generator<void> {
  for (const [x, y, salt] of [[214, -352, 4], [74, -376, 19]] as const) {
    if (touches(p, x, y - 130, x + 140, y + 30, 20)) {
      sail(p, { x, y, a: [0.97, 0.2], b: [0.13, -0.98], wide: 126, high: 121, salt, lost: 0 })
      yield
    }
  }
  barIn(p, MAST.x0, MAST.y0 + 6, MAST.x1, MAST.y1, 5, FRAME[2])
  for (const [x, y, r] of TANKS) {
    barIn(p, x, 160, x, y, 5, FRAME[1])
    const skin = cleanOf({ wide: 18, r, salt: 31 + x, mid: y, band: dyes.mid })
    ballIn(p, x, y, r, skin)
    barIn(p, x - r + 2, y, x + r - 2, y, 2, FRAME[0])
  }
  trussIn(p, { x0: BRIDGE.x0, y0: BRIDGE.y, x1: BRIDGE.x1, y1: BRIDGE.y, wide: BRIDGE.half * 2, step: 24, rail: 5, inks: STEEL })
  trussIn(p, { x0: UNDER.x0, y0: UNDER.y, x1: UNDER.x1, y1: UNDER.y, wide: UNDER.half * 2, step: 24, rail: 5, inks: STEEL })
  drumIn(p, TUBE.x0, TUBE.x1, 0, TUBE.r, TUBE.r, (x) => ((x + 900) % 13 < 2 ? FRAME[1] : NEW[1]))
}

/* The way up round the first post: two broad steps on stays, and a small lamp at the edge of everything one leaps to, from below as from above. */
export function laySteps(p: Plate): void {
  for (const { x0, x1, y } of STEPS) {
    barIn(p, x0, y + 24, x1 - 5, y + 5, 3, FRAME[2])
    flatIn(p, { x0, y0: y, x1, y1: y + 5 }, (x, j) => (j > y + 3 ? FRAME[1] : (x - x0) % 12 < 7 ? RAIL : FRAME[0]), 0, -0.7)
  }
  for (const { x, y } of UPWARD) {
    barIn(p, x, y + 11, x, y + 1, 2, FRAME[3])
  }
}

/* The clamp her tail stands in, and the entry with light in its mouth. */
export function layDoor(p: Plate, dyes: Dyes): void {
  trussIn(p, { x0: -312, y0: -1, x1: -56, y1: -1, wide: 22, step: 22, rail: 4, inks: STEEL })
  flatIn(p, { x0: DOCK.x - 40, y0: DOCK.sole, x1: DOCK.x + 40, y1: DOCK.sole + 5 }, (x) => ((x + 302) % 16 < 8 ? RAIL : FRAME[1]), 0, -0.7)
  for (const side of [-1, 1]) {
    barIn(p, DOCK.x + side * 37, DOCK.sole + 3, DOCK.x + side * 40, DOCK.sole - 10, 3, FRAME[2])
    barIn(p, DOCK.x + side * 40, DOCK.sole - 10, DOCK.x + side * 32, DOCK.sole - 16, 3, FRAME[3])
  }
  drumIn(p, -60, 0, 0, 34, 34, cleanOf({ wide: 18, r: 34, salt: 21, mid: 0, band: dyes.mid }))
  drumIn(p, -76, -58, -24, 17, 17, (x) => (x < -73 ? RAIL : x % 6 === 0 ? SEAM : FRAME[2]))
  if (!touches(p, -80, -40, -70, -8)) {
    return
  }
  for (let j = -14; j <= 14; j++) {
    const half = 4.5 * Math.sqrt(1 - (j / 15) ** 2)
    for (let i = -half; i <= half; i++) {
      p.put(-75 + i, -24 + j, Math.abs(j) > 12 ? EDGE : WARM, 0, 0, 1)
    }
  }
}
