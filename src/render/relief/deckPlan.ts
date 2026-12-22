import type { Surface } from '../../surface/types'
import { BELT_REACH, BELT_STEPS, DECK_TONES, LAYOUT, LONE_SPOTS, ROW_SPOTS, STORM_CHANCE, type DeckKind } from './deck.constants'
import { ramp01, TAU, unit } from './groundGrid'

/* An oval of cloud turning in the winds: where it sits, how wide it is across the lanes (radians), which way it turns, and its tone. */
export interface Oval {
  lat: number
  lon: number
  r: number
  turn: 1 | -1
  tone: number
}

/* What a deck is made of (LB-134), from its seed alone: the tone of its lanes by latitude, and its storms. The great storm stands where the surface's own map has it (surface/giants.ts). The small ovals gather in a few latitudes, so the lanes between them are free to move. */
export interface DeckPlan {
  kind: DeckKind
  seed: number
  belts: Float32Array
  ovals: readonly Oval[]
}

export function deckKindOf(surface: Surface): DeckKind {
  switch (surface.kind ?? surface.cls) {
    case 'hot-jupiter':
      return 'hot'
    case 'ice-giant':
      return 'ice'
    case 'sub-neptune':
      return 'haze'
    case 'greenhouse':
      return 'smother'
    default:
      return 'gas'
  }
}

/* The tone of the lanes at a latitude, which the winds may push a little past a pole. */
export function beltAt(belts: Float32Array, lat: number): number {
  const k = ((lat + BELT_REACH) * (BELT_STEPS / (2 * BELT_REACH))) | 0
  return belts[k < 0 ? 0 : k >= BELT_STEPS ? BELT_STEPS - 1 : k]
}

function beltsOf(kind: DeckKind, seed: number): Float32Array {
  const { pairs, morePairs, soft, pale, dark } = LAYOUT[kind]
  const lanes = 2 * (pairs + morePairs * unit(seed, 0x22))
  const edges = [-BELT_REACH]
  const tones: number[] = []
  while (edges[tones.length] < BELT_REACH) {
    const k = tones.length
    edges.push(edges[k] + ((2 * BELT_REACH) / lanes) * (0.45 + 1.1 * unit(seed ^ 0x23, k)))
    const [from, more] = k % 2 === 0 ? pale : dark
    tones.push(from + more * unit(seed ^ 0x24, k))
  }
  const out = new Float32Array(BELT_STEPS)
  let k = 0
  for (let i = 0; i < BELT_STEPS; i++) {
    const lat = -BELT_REACH + ((i + 0.5) * 2 * BELT_REACH) / BELT_STEPS
    while (k < tones.length - 1 && lat > edges[k + 1]) {
      k++
    }
    const up = 0.5 * ramp01(edges[k + 1] - soft, edges[k + 1] + soft, lat)
    const down = 0.5 * ramp01(edges[k] + soft, edges[k] - soft, lat)
    out[i] = tones[k] * (1 - up - down) + (tones[k + 1] ?? tones[k]) * up + (tones[k - 1] ?? tones[k]) * down
  }
  return out
}

function ovalsOf(kind: DeckKind, seed: number): Oval[] {
  const out: Oval[] = []
  const add = (lat: number, lon: number, r: number, tone: number): void => {
    out.push({ lat, lon, r, turn: lat > 0 ? -1 : 1, tone })
  }
  if (kind === 'haze' || kind === 'smother') {
    return out
  }
  const stormLat = (unit(seed, 0x52) - 0.5) * 0.9
  const stormy = unit(seed, 0x51) < STORM_CHANCE
  if (stormy) {
    add(stormLat, unit(seed, 0x53) * TAU - Math.PI, 0.17 + 0.1 * unit(seed, 0x54), kind === 'ice' ? 1 : 0.8 + 0.2 * unit(seed, 0x55))
  }
  if (kind !== 'gas') {
    return out
  }
  const row = (unit(seed, 0x56) < 0.5 ? -1 : 1) * (0.55 + 0.25 * unit(seed, 0x57))
  const spots = ROW_SPOTS + (seed % 6)
  for (let k = 0; k < spots; k++) {
    add(row + 0.02 * Math.sin(k * 3), unit(seed, 0x58) * TAU + k * 0.42, 0.045 + 0.02 * unit(seed, 0x59 + k), 0)
  }
  /* The rest keep to the great storm's latitude and to one across the equator from the row. */
  const across = -row * (0.8 + 0.3 * unit(seed, 0x5d))
  for (let k = 0; k < LONE_SPOTS; k++) {
    const lane = stormy && k % 3 === 0 ? stormLat : across
    add(lane + 0.1 * (unit(seed ^ 0x5a, k) - 0.5), unit(seed ^ 0x5b, k) * TAU, 0.04 + 0.05 * unit(seed ^ 0x5c, k), k % 2 === 0 ? 0.9 : 0)
  }
  return out
}

const plans = new WeakMap<Surface, DeckPlan>()

export function deckPlanOf(surface: Surface): DeckPlan {
  let plan = plans.get(surface)
  if (plan === undefined) {
    const kind = deckKindOf(surface)
    const { seed } = surface
    plan = { kind, seed, belts: beltsOf(kind, seed), ovals: ovalsOf(kind, seed) }
    plans.set(surface, plan)
  }
  return plan
}

export function toneOf(t: number): number {
  const k = (t * DECK_TONES) | 0
  return k < 0 ? 0 : k >= DECK_TONES ? DECK_TONES - 1 : k
}
