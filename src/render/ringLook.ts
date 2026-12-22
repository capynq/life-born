import { hash32 } from '../sim/rng'
import { ringKeyOf, ringOpacity, type RingSpec } from '../surface/rings'
import { CUT_HALF, EDGE_CLEAR, GAP_HALF, HALF_SAMPLES, INNER_THIN, LOOKS_KEPT, PLATE_DENSITY, PLATE_WANDER, RING_INKS, RING_PLATES_MIN, RING_PLATES_MORE, RING_STEPS, RINGLET_DARK_FROM, RINGLET_STEPS } from './ring.constants'

/* A ring from its inner edge to its outer one, in RING_STEPS steps: how dense it is, its lit ink and its dark one. */
export interface RingLook {
  density: Float32Array
  ink: Uint8Array
  dark: Uint8Array
  /* The ink most of its inner half wears, and most of its outer one. */
  halves: readonly [number, number]
}

const looks = new Map<string, RingLook>()

function unit(seed: number, k: number): number {
  return hash32(seed | 0, k) / 4294967296
}

/* One look for a ring at every size (LB-134), from its own numbers (a caller may make the ring's facts anew each frame): three to five plates cut apart, each with its inks, its density and its fine ringlets; empty wherever the ring itself is (ringOpacity). */
export function ringLookOf(ring: RingSpec): RingLook {
  const key = `${ringKeyOf(ring)}:${ring.gapOuter.toFixed(3)}:${ring.stuff ?? ''}`
  let look = looks.get(key)
  if (look === undefined) {
    look = build(ring)
    if (looks.size >= LOOKS_KEPT) {
      looks.delete(looks.keys().next().value as string)
    }
    looks.set(key, look)
  }
  return look
}

/* The ink most of one half of the ring's width wears, each step by its density. */
function halfInk({ density, ink }: Pick<RingLook, 'density' | 'ink'>, half: 0 | 1): number {
  const weight = new Map<number, number>()
  let best = ink[0]
  for (let k = 0; k < HALF_SAMPLES; k++) {
    const q = Math.floor(((half + (k + 0.5) / HALF_SAMPLES) / 2) * RING_STEPS)
    weight.set(ink[q], (weight.get(ink[q]) ?? 0) + density[q])
  }
  let top = 0
  for (const [colour, sum] of weight) {
    if (sum > top) {
      top = sum
      best = colour
    }
  }
  return best
}

function build(ring: RingSpec): RingLook {
  const { seed, inner, outer } = ring
  const span = outer - inner
  const inks = RING_INKS[ring.stuff ?? (unit(seed, 59) < 0.5 ? 'warm' : 'pale')]
  const plates = RING_PLATES_MIN + (seed % RING_PLATES_MORE)
  const cuts = Array.from({ length: plates + 1 }, (_, k) => (k === 0 ? 0 : k === plates ? 1 : k / plates + PLATE_WANDER * (unit(seed, 60 + k) - 0.5)))
  const gap = ((ring.gapInner + ring.gapOuter) / 2 - inner) / span
  const out = { density: new Float32Array(RING_STEPS), ink: new Uint8Array(RING_STEPS), dark: new Uint8Array(RING_STEPS) }
  let plate = 0
  for (let q = 0; q < RING_STEPS; q++) {
    const f = q / (RING_STEPS - 1)
    while (plate < plates - 1 && f > cuts[plate + 1]) {
      plate++
    }
    const [lit, dark] = inks[hash32(seed, 70 + plate) % inks.length]
    const ringlet = unit(seed ^ 0x99, Math.floor(q / RINGLET_STEPS))
    out.ink[q] = ringlet > RINGLET_DARK_FROM ? dark : lit
    out.dark[q] = dark
    const open = f < EDGE_CLEAR || f > 1 - EDGE_CLEAR || Math.abs(f - gap) < GAP_HALF || (plate < plates - 1 && Math.abs(f - cuts[plate + 1]) < CUT_HALF) || ringOpacity(ring, inner + span * f) === 0
    const thin = PLATE_DENSITY[hash32(seed, 80 + plate) % PLATE_DENSITY.length] * (plate === 0 ? INNER_THIN : 1)
    out.density[q] = open ? 0 : Math.min(1, thin * (0.72 + 0.5 * ringlet))
  }
  return { ...out, halves: [halfInk(out, 0), halfInk(out, 1)] }
}
