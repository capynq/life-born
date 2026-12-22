import { CELL_NIGHT, CELL_RAMP_FLAT } from '../../surface/biomes'
import { HEAT_STEPS, lookKeyOf, NEUTRAL_LOOK, recolour, rockTintOf, scorchDarken, scorchOf, SKIPPED, starGainOf, type RampInputs } from '../../surface/look'
import type { Climate } from '../../surface/types'
import { C } from '../palette'
import { KEPT_ROWS, MATERIALS, RAMP_STEPS, ROW_COUNT } from './materials.constants'

/* One row per material: its six steps, its night colour and a spare, so a row is found by a shift. */
export const RAMP_ROW = 8
export const NIGHT_AT = 6
const KEPT_STEPS = [0, 0, 1, 2, 2, 3] as const
const TINT_SHARE = 0.9
/* How much of the star's tint reaches the ground: with all of it neighbouring steps would snap to different hues. */
const STAR_SHARE = 0.5
const NIGHT_HEAT = 0.5
const KEPT = 64
const NEUTRAL: RampInputs = { gas: false, ice: false, family: 0, massEarth: 1, tempK: 280, look: NEUTRAL_LOOK }

const built = new Map<string, Uint8Array>()

function deckOf(climate: Climate | undefined): Climate | undefined {
  return climate?.tint?.gas === true || climate?.tint?.ice === true ? climate : undefined
}

/* The colours a world's materials are lit through: each step tinted by its metals, age, mass and cold as far as the material takes it, reddened by its heat and coloured by its star. The deepest darks stay as they are, so shade is shade on every world, but heat reaches one step further down. */
export function reliefRamps(climate: Climate | undefined): Uint8Array {
  const deck = deckOf(climate)
  const tint = climate?.tint ?? NEUTRAL
  const heat = Math.round((climate?.heat ?? 0) * HEAT_STEPS) / HEAT_STEPS
  const key = `${lookKeyOf(tint)}|${heat}|${deck?.tint === undefined ? '' : lookKeyOf(deck.tint)}`
  const hit = built.get(key)
  if (hit !== undefined) {
    return hit
  }
  const out = build(tint, heat, deck)
  if (built.size >= KEPT) {
    built.delete(built.keys().next().value as string)
  }
  built.set(key, out)
  return out
}

function softened(gain: number): number {
  return 1 + (gain - 1) * STAR_SHARE
}

function build(inputs: RampInputs, heat: number, deck: Climate | undefined): Uint8Array {
  const solid = !inputs.gas && !inputs.ice
  const rock = solid ? rockTintOf(inputs.look.metals, inputs.look.age, inputs.massEarth, inputs.tempK) : null
  const full = starGainOf(inputs.look.tone)
  const gain: readonly [number, number, number] | null = full === null ? null : [softened(full[0]), softened(full[1]), softened(full[2])]
  const hot = scorchOf(heat)
  const out = new Uint8Array(ROW_COUNT * RAMP_ROW)
  MATERIALS.forEach((m, row) => {
    const at = row * RAMP_ROW
    for (let k = 0; k < RAMP_STEPS; k++) {
      let c = m.ramp[k]
      if (SKIPPED.has(c) || c < C.navy) {
        out[at + k] = c
        continue
      }
      const shade = c === C.navy
      if (!shade && rock !== null && m.tint > 0) {
        c = recolour(c, rock, m.tint * TINT_SHARE, 0, null)
      }
      if (heat > 0 && m.heat) {
        c = recolour(c, hot, 1, scorchDarken(heat), null)
      }
      if (!shade && gain !== null && (m.heat || m.water)) {
        c = recolour(c, { rgb: [0, 0, 0], amount: 0 }, 0, 0, gain)
      }
      out[at + k] = c
    }
    out[at + NIGHT_AT] = m.heat && heat >= NIGHT_HEAT ? C.crust : m.night
  })
  const ramp = deck?.ramp ?? CELL_RAMP_FLAT
  const night = deck?.night ?? CELL_NIGHT
  for (const { row, shade } of KEPT_ROWS) {
    for (let k = 0; k < RAMP_STEPS; k++) {
      out[row * RAMP_ROW + k] = ramp[shade * 4 + KEPT_STEPS[k]]
    }
    out[row * RAMP_ROW + NIGHT_AT] = night[shade]
  }
  return out
}
