import { hash32 } from '../sim/rng'
import { C } from './palette'
import { BOIL_STEPS, CELL_HEAT, CELL_PLACE, COOL_INKS, GIANT_CELLS, GIANT_TONES, LUMPS, PLUMES, SALT } from './star.constants'

/* What a giant's disc is made of, in radii, for the sprites of the map (giantBall.ts) and the large one on the way into it (giantLarge.ts). */

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296

export interface Cell {
  x: number
  y: number
  heat: number
}

/* A few huge cells that brighten and fade in turn. */
export function cellsOf(seed: number, step: number): Cell[] {
  const turn = (step / BOIL_STEPS) * TAU
  return Array.from({ length: GIANT_CELLS }, (_, i) => {
    const a = (i / GIANT_CELLS) * TAU * CELL_PLACE.winds + hash32(seed, i) * UNIT * CELL_PLACE.jitter
    const q = i === 0 ? CELL_PLACE.first : CELL_PLACE.from + CELL_PLACE.spread * hash32(seed, i + SALT.cell) * UNIT
    return { x: Math.cos(a) * q, y: Math.sin(a) * q, heat: CELL_HEAT.mid + CELL_HEAT.swing * Math.sin(turn + i * CELL_HEAT.lag) }
  })
}

/* What the cells give a place of the disc (in radii): light, which the limb thins, and the shade of the lanes between them. */
export interface CellTone {
  heat: number
  shade: number
}

export function cellTone(cells: readonly Cell[], x: number, y: number, out: CellTone): CellTone {
  let near = Infinity
  let next = Infinity
  let heat = 0
  for (const c of cells) {
    const q = Math.hypot(x - c.x, y - c.y)
    if (q < near) {
      next = near
      near = q
      heat = c.heat
    } else if (q < next) {
      next = q
    }
  }
  const lane = Math.min(1, (next - near) / GIANT_TONES.laneWide)
  out.heat = GIANT_TONES.cell * lane * heat * (1 - near)
  out.shade = (1 - lane) * GIANT_TONES.lane
  return out
}

/* Along COOL_INKS, at a depth `limb` of the ball. */
export const toneAt = (heat: number, shade: number, limb: number): number =>
  Math.min(COOL_INKS.length - 1.001, Math.max(0, GIANT_TONES.rim + GIANT_TONES.limb * limb + heat * (GIANT_TONES.edgeOn + (1 - GIANT_TONES.edgeOn) * limb) - shade))

/* The edge at an angle, in radii, and whether gas comes off it there. */
export const edgeAt = (a: number, seed: number, turn: number): number => 1 + LUMPS.slow * Math.sin(3 * a + seed) + LUMPS.quick * Math.sin(7 * a + seed * 2.3 + turn)
export const plumeAt = (a: number, seed: number): boolean => Math.sin(2 * a + seed * 1.7) + 0.6 * Math.sin(5 * a + seed) > PLUMES.from
export const gasInk = (out: number): number => (out < PLUMES.hot ? C.starDeepRed : C.maroon)
