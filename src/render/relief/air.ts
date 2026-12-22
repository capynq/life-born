import { isCloudWorld } from '../../surface/morphPlan'
import type { Climate, Surface } from '../../surface/types'
import { BAYER4 } from '../dither'
import { BLUE_AIR, DECK_AIR, DUST_AIR, PALE_AIR, type Air } from './air.constants'
import { limbInkOf } from './deckRamps'
import { deckKindOf } from './deckPlan'
import { groundKindOf } from './groundBake'
import { FULL_RIM_R, RIM_DENSITY, TINY_RIM_R } from './reliefShade.constants'

/* The air of a whole picture (LB-134): one air for each place of the dither pattern, so that through a change the limb turns pixel by pixel, as much of it as the surface has turned; and how strongly it all whitens the ground near the limb. */
export interface AirMix {
  airs: readonly (Air | null)[]
  haze: number
}

/* A desert has thin, dusty air though the surface model gives it none; rock, lava and ice shells are bare. */
export function airOf(surface: Surface, climate: Climate | undefined): Air | null {
  if (isCloudWorld(surface)) {
    const kind = deckKindOf(surface)
    return kind === 'gas' ? { ...DECK_AIR.gas, day: limbInkOf(climate?.tint?.family ?? 0) } : DECK_AIR[kind]
  }
  if (climate?.airless === true || surface.craters !== undefined) {
    return null
  }
  switch (groundKindOf(surface)) {
    case 'desert':
      return DUST_AIR
    case 'frozen':
    case 'land':
      return !surface.atmosphere ? null : climate?.paleSky === true ? PALE_AIR : BLUE_AIR
    default:
      return null
  }
}

/* The airs of the grounds a picture shows, each over as much of the limb as its ground has of the cells. */
export function airMixOf(airs: readonly (Air | null)[], pick: Uint8Array | null): AirMix | null {
  if (airs.every((air) => air === null)) {
    return null
  }
  const shares = airs.map(() => (pick === null ? 1 : 0))
  pick?.forEach((side) => {
    shares[side] += 1 / pick.length
  })
  const haze = airs.reduce((sum, air, side) => sum + (air?.haze ?? 0) * shares[side], 0)
  return {
    haze,
    airs: Array.from(BAYER4, (_, place) => {
      /* A step aside in the pattern: the place itself decides how dense the limb is there. */
      let left = BAYER4[(place & 12) | ((place + 1) & 3)]
      return airs[Math.max(0, shares.findIndex((share) => (left -= share) < 0))]
    }),
  }
}

/* The limb's colours for a globe of radius R at each place of the pattern, -1 where there is no air, and how thick its inner edge is there. */
export interface RimInks {
  day: Int16Array
  night: Int16Array
  dense: Float32Array
}

/* A world without air has a bare edge. */
export const NO_RIM: RimInks = { day: new Int16Array(16).fill(-1), night: new Int16Array(16).fill(-1), dense: new Float32Array(16) }

const inks: RimInks = { day: new Int16Array(16), night: new Int16Array(16), dense: new Float32Array(16) }

export function rimInksOf({ airs }: AirMix, R: number, unlit: boolean): RimInks {
  const full = Math.min(1, Math.max(0, (R - TINY_RIM_R) / (FULL_RIM_R - TINY_RIM_R)))
  airs.forEach((air, place) => {
    const share = air === null ? 0 : air.tiny === null ? 1 : full
    const calm = air !== null && air.tiny !== null && BAYER4[place] >= share ? air.tiny : null
    inks.day[place] = air === null ? -1 : calm?.day ?? (unlit ? air.dim : air.day)
    inks.night[place] = air === null ? -1 : calm?.night ?? air.night
    inks.dense[place] = RIM_DENSITY * share
  })
  return inks
}
