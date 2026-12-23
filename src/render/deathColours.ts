import { hash32 } from '../sim/rng'
import { clamp01 } from './bangFx'
import { COLOUR_SALT, GAS, HAZE_STEP, LEAN, MASSES, TRIO_ROOM, TRIOS, type Gas } from './deathColours.constants'
import { DEATH_SHAPES } from './death.constants'
import type { DeathShape } from './deathShape'
import { PALETTE_RGB } from './palette'
import type { CloudShellLook } from './shells'

const UINT32 = 4294967296

/* One star's gas: a ramp for each hue of its painting, and the same as light for the haze round it. */
export interface DeathColours {
  id: number
  ramps: readonly (readonly number[])[]
  haze: CloudShellLook
}

const light = (gas: Gas): [number, number, number] => {
  const at = GAS[gas][HAZE_STEP] * 3
  const rgb = [PALETTE_RGB[at], PALETTE_RGB[at + 1], PALETTE_RGB[at + 2]]
  const most = Math.max(...rgb)
  return [rgb[0] / most, rgb[1] / most, rgb[2] / most]
}

const COLOURS: Record<string, readonly DeathColours[]> = Object.fromEntries(
  DEATH_SHAPES.map((shape, s) => [shape, TRIOS[shape].map(([wall, fill, third], k) => ({ id: s * TRIO_ROOM + k, ramps: [GAS[wall], GAS[fill], GAS[third]], haze: { rim: light(fill), interior: light(fill), filament: light(wall) } }))]),
)

/* The colours of one star's cloud, from its seed, with its mass leaning the choice. The event has the mass in more digits than the body does after a reload, so both are cut to the same. */
export function coloursOf(shape: DeathShape, seed: number, mass: number): DeathColours {
  const all = COLOURS[shape]
  const [least, most] = MASSES[shape]
  const heavy = clamp01((Math.fround(mass) - least) / (most - least))
  const pick = Math.pow(hash32(seed, COLOUR_SALT) / UINT32, Math.pow(LEAN, 1 - 2 * heavy))
  return all[Math.min(all.length - 1, Math.floor(pick * all.length))]
}
