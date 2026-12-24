import { hash32 } from '../../sim/rng'
import { HALL, MAT, PLAN, PLANT_HALLS, RUINED } from './colonies.constants'
import type { Tone } from './colonyPen'
import { PART, type Part } from './colonyPlans'

/* What lies flat on the ground (LB-143): cleared fields, pads, panels, glasshouses, farmland, decks and sunk halls. `px` is how many pixels a radius of the globe is: detail finer than a pixel is left out. */

const ring = (i: number, j: number, inner: number, rim: number, floor: number): number => {
  const d = i * i + j * j
  return d > 1 ? -1 : d > inner * inner ? rim : floor
}

const hexAt = (i: number, j: number): number => Math.max(Math.abs(j), Math.abs(0.5 * j) + 0.866 * Math.abs(i))

const thin = (px: number, size: number): number => Math.max(0, 1 - Math.max(1, 0.14 * px * size) / (px * size))

function farmTone(own: number, px: number): Tone {
  const crops = [MAT.grain, MAT.meadow, MAT.orchard, MAT.soil]
  const seed = Math.floor(own * 997)
  const split = 2 + (seed % 2)
  return (i, j) => {
    const plot = Math.floor((i + 1) * 0.5 * split) + 3 * Math.floor(j + 1)
    const crop = crops[(hash32(seed, 5) + plot * (seed % 3 + 1)) & 3]
    return px * 0.05 >= 4 && Math.floor((j + 1) * 6) % 3 === 2 ? MAT.path : crop
  }
}

/* The tone of a piece, or null for one that is drawn otherwise. */
export function toneOf(part: Part, plan: number, px: number, on: boolean): Tone | null {
  const edge = thin(px, part.w)
  switch (part.kind) {
    case PART.field:
      return plan === PLAN.garden ? (i, j) => ring(i, j, 1, MAT.path, MAT.path) : (i, j) => ring(i, j, edge, MAT.kerb, MAT.packed)
    case PART.melt:
      return (i, j) => ring(i, j, edge, MAT.meltEdge, MAT.melt)
    case PART.wall:
      return (i, j) => ring(i, j, edge, MAT.wall, MAT.yard)
    case PART.pad:
      return (i, j) => ring(i, j, edge, MAT.padRim, MAT.padFloor)
    case PART.deck:
      return (i, j) => {
        const d = Math.sqrt(i * i + j * j)
        return d > 1 ? -1 : d > edge ? MAT.foam : d > 2 * edge - 1 ? MAT.deckEdge : MAT.deck
      }
    case PART.panels: {
      const cols = px * part.w >= 4.5 ? 3 : 2
      return px * part.w < 2 ? () => MAT.panel : (i, j) => {
        const at = (i + 1) * 0.5 * cols
        return at - Math.floor(at) > 1 - (1.2 * cols) / (2 * px * part.w) ? -1 : j > 0.25 ? MAT.panel : MAT.panelEdge
      }
    }
    case PART.glass:
      return (i, j) => (j > 1 - 2 / Math.max(2, 2 * px * part.h) ? MAT.glassRib : Math.abs(i) < 0.6 / Math.max(1, px * part.w) ? MAT.glassRib : MAT.glass)
    case PART.farm:
      return farmTone(part.own, px)
    case PART.hall: {
      /* A hall whose people have let its fires go out is cold and grey inside, by day as well. */
      const heart = on ? MAT.warmHeart : MAT.rubble
      const floor = !on ? MAT.hollow : !part.core && part.own < PLANT_HALLS ? MAT.plants : MAT.warmFloor
      return (i, j) => {
        const d = hexAt(i, j) / HALL.wall
        return d > 1 ? -1 : d > Math.min(HALL.floor, edge) ? MAT.iceWall : d < HALL.heart ? heart : floor
      }
    }
    default:
      return null
  }
}

/* The same once its people are gone: broken walls round a dark floor, farmland back to dust, and gaps where the ground has taken it. */
export function ruinTone(tone: Tone, part: Part): Tone {
  const seed = Math.floor(part.own * 255) + part.kind * 256
  return (i, j) => {
    const was = tone(i, j)
    if (was < 0 || (hash32(seed, Math.floor((i + 1) * 4) * 16 + Math.floor((j + 1) * 4)) & 3) === 0) {
      return -1
    }
    return RUINED[was] ?? was
  }
}
