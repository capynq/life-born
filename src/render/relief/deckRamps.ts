import { HEAT_STEPS, recolour, scorchDarken, scorchOf, SKIPPED } from '../../surface/look'
import { C, PALETTE_RGB } from '../palette'
import { COLD_NIGHT, DECK_TONES, GAS_RAMPS, GIANT_HEAT_SHARE, HAZE_RAMPS, HOT_NIGHT_STEP, HOT_RAMPS, ICE_RAMPS, LEAST_LIFT, LIMB_STEP, PALE_TONES, RAMP_SNAP, SMOTHER_FAINT, SMOTHER_NIGHT, SMOTHER_RAMPS, type DeckKind } from './deck.constants'
import { FAINT_AT, NIGHT_AT, RAMP_ROW, RAMP_STEPS } from './materials.constants'

type Gain = readonly [number, number, number] | null
const NO_TINT = { rgb: [0, 0, 0], amount: 0 } as const

function rampsOf(kind: DeckKind, family: number): readonly (readonly number[])[] {
  switch (kind) {
    case 'hot':
      return HOT_RAMPS
    case 'smother':
      return SMOTHER_RAMPS
    case 'haze':
      return HAZE_RAMPS
    case 'ice':
      return ICE_RAMPS[family % ICE_RAMPS.length]
    default:
      return GAS_RAMPS[family % GAS_RAMPS.length]
  }
}

/* The ink among a deck's own that lies nearest a mix of two of them, so a mixed tone never strays to another hue. */
function between(inks: readonly number[], a: number, b: number, f: number): number {
  let best = a
  let least = Infinity
  for (const ink of inks) {
    let d = 0
    for (let c = 0; c < 3; c++) {
      d += (PALETTE_RGB[a * 3 + c] * (1 - f) + PALETTE_RGB[b * 3 + c] * f - PALETTE_RGB[ink * 3 + c]) ** 2
    }
    if (d < least) {
      least = d
      best = ink
    }
  }
  return best
}

function brightnessOf(ink: number): number {
  return 0.2126 * PALETTE_RGB[ink * 3] + 0.7152 * PALETTE_RGB[ink * 3 + 1] + 0.0722 * PALETTE_RGB[ink * 3 + 2]
}

/* What a second star lights of a lane's night: the first of its steps that is clearly brighter than that night, whatever its own star makes of them. */
function faintOf(out: Uint8Array, row: number): number {
  const over = brightnessOf(out[row + NIGHT_AT]) + LEAST_LIFT
  const steps = out.subarray(row, row + RAMP_STEPS)
  return steps.find((ink) => brightnessOf(ink) > over) ?? steps[RAMP_STEPS - 1]
}

/* The colour of a gas giant's limb: its own pale cloud in half light. */
export function limbInkOf(family: number): number {
  return rampsOf('gas', family)[0][LIMB_STEP]
}

/* Writes a deck's twelve tones, a row each of six steps, its night and what a second star lights of it, from row `at` of `out`: mixed between the four ramps of its kind and family, reddened where a giant runs warm, and coloured by its star. */
export function writeDeckRows(out: Uint8Array, at: number, kind: DeckKind, family: number, heat: number, gain: Gain): void {
  const set = rampsOf(kind, family)
  const inks = [...new Set(set.flat())]
  const warm = heat > 0 && (kind === 'gas' || kind === 'ice') ? Math.round(heat * HEAT_STEPS) / HEAT_STEPS : 0
  for (let tone = 0; tone < DECK_TONES; tone++) {
    const row = (at + tone) * RAMP_ROW
    const t = (tone / (DECK_TONES - 1)) * (set.length - 1)
    const j = Math.min(set.length - 2, Math.floor(t))
    const f = t - j
    for (let k = 0; k < RAMP_STEPS; k++) {
      let c = f < RAMP_SNAP ? set[j][k] : f > 1 - RAMP_SNAP ? set[j + 1][k] : between(inks, set[j][k], set[j + 1][k], f)
      if (!SKIPPED.has(c) && c > C.navy) {
        if (warm > 0) {
          c = recolour(c, scorchOf(warm * GIANT_HEAT_SHARE), 1, scorchDarken(warm * GIANT_HEAT_SHARE), null)
        }
        if (gain !== null) {
          c = recolour(c, NO_TINT, 0, 0, gain)
        }
      }
      out[row + k] = c
    }
    if (kind === 'hot') {
      const glow = out[row + HOT_NIGHT_STEP]
      out.fill(glow, row, row + HOT_NIGHT_STEP)
      out[row + NIGHT_AT] = glow
      out[row + FAINT_AT] = faintOf(out, row)
    } else {
      const lane = tone < PALE_TONES ? 0 : 1
      out[row + NIGHT_AT] = (kind === 'smother' ? SMOTHER_NIGHT : COLD_NIGHT)[lane]
      out[row + FAINT_AT] = kind === 'smother' ? SMOTHER_FAINT[lane] : faintOf(out, row)
    }
  }
}
