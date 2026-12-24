import { hash32 } from '../../sim/rng'
import { DISC_GREAT, DISC_INNER, DISC_RATIO_JOIN, FINE_GAP_WIDE, FINE_GAPS, FINE_STEPS, STEPS } from './disc.constants'
import type { DiscStage } from './discStage'

/* A gap a moon keeps, as shares of the disc's width. */
export interface DiscGap {
  at: number
  wide: number
}

/* A disc's make-up from the inside out as running sums, so a pixel reads the mean over its own width and fine ringlets never beat against the pixel grid. */
export interface DiscTable {
  dust: Float32Array
  ice: Float32Array
}

/* Whose disc it is and how great. */
export interface DiscMake {
  seed: number
  great: number
}

/* What a giant's disc is made of whatever its age: how dense each step is and where in its plates it lies. */
interface Grain {
  dust: Float32Array
  plate: Float32Array
  /* The narrow gaps of a great disc, fully open. */
  fine: readonly DiscGap[]
}

const unit = (n: number, salt: number): number => hash32(n, salt) / 4294967296
const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

function wave(x: number, seed: number): number {
  const i = Math.floor(x)
  const f = x - i
  const a = unit(i, seed)
  return a + (unit(i + 1, seed) - a) * f * f * (3 - 2 * f)
}

/* How many times as wide as the widest ordinary disc, beside its giant, a disc is: 1 for all the ordinary ones. */
export function finenessOf(great: number): number {
  return 1 + (Math.ceil(great * FINE_STEPS) / FINE_STEPS) * (DISC_GREAT[0] / (DISC_RATIO_JOIN - DISC_INNER))
}

/* The narrow gaps of a great disc, one somewhere in each equal share of its width. */
function fineGaps(seed: number, great: number): DiscGap[] {
  const [least, most] = FINE_GAP_WIDE
  const count = Math.round(FINE_GAPS * great)
  return Array.from({ length: count }, (_, k) => ({ at: 0.06 + (0.88 * (k + 0.15 + 0.7 * unit(k, seed + 6))) / count, wide: least + (most - least) * Math.pow(unit(k, seed + 7), 2) }))
}

/* Plates of uneven width and density, ringlets laid over them. */
function grainOf(seed: number, great: number): Grain {
  const fineness = finenessOf(great)
  const dust = new Float32Array(STEPS)
  const plate = new Float32Array(STEPS)
  let k = 0
  let to = 0
  let dense = 0
  let lies = 0
  for (let q = 0; q < STEPS; q++) {
    const f = (q + 0.5) / STEPS
    while (f > to) {
      to += (0.025 + 0.09 * Math.pow(unit(k, seed), 1.5)) / fineness
      dense = 0.34 + 0.66 * unit(k, seed + 1)
      lies = to + 0.22 * (unit(k, seed + 5) - 0.5)
      k++
    }
    dust[q] = dense * (0.3 + 1.05 * wave(f * 90 * fineness, seed + 2)) * (0.62 + 0.6 * wave(f * 34 * fineness, seed + 3))
    plate[q] = lies
  }
  return { dust, plate, fine: fineGaps(seed, great) }
}

const GRAINS_MOST = 64
const grains = new Map<string, Grain>()

function grainFor(seed: number, great: number): Grain {
  const key = `${seed}|${finenessOf(great)}`
  let grain = grains.get(key)
  if (grain === undefined) {
    if (grains.size >= GRAINS_MOST) {
      grains.clear()
    }
    grain = grainOf(seed, great)
    grains.set(key, grain)
  }
  return grain
}

/* A moon sweeps its gap clean and heaps the dust at both its edges. */
function swept(dust: number, f: number, gaps: readonly DiscGap[]): number {
  let left = dust
  for (const gap of gaps) {
    const off = Math.abs(f - gap.at) / (gap.wide / 2)
    if (off < 1) {
      return 0
    }
    if (off < 1.35) {
      left = Math.max(left, 0.95)
    }
  }
  return left
}

export function newTable(): DiscTable {
  return { dust: new Float32Array(STEPS + 1), ice: new Float32Array(STEPS + 1) }
}

export function tableInto(out: DiscTable, { seed, great }: DiscMake, stage: Pick<DiscStage, 'gaps' | 'fade' | 'frost' | 'density'>, moons: readonly DiscGap[]): DiscTable {
  const { dust, plate, fine } = grainFor(seed, great)
  const gaps = fine.length === 0 || stage.gaps <= 0 ? moons : [...moons, ...fine.map(({ at, wide }) => ({ at, wide: wide * stage.gaps }))]
  for (let q = 0; q < STEPS; q++) {
    const f = (q + 0.5) / STEPS
    const left = Math.min(1, swept(dust[q], f, gaps) * smooth(0, 0.03, f) * (1 - smooth(1 - stage.fade, 1, f)))
    out.dust[q + 1] = out.dust[q] + left * stage.density
    out.ice[q + 1] = out.ice[q] + (plate[q] > stage.frost ? 1 : 0)
  }
  return out
}

export function meanOf(sums: Float32Array, from: number, to: number): number {
  const i = Math.min(STEPS - 1, Math.max(0, Math.round(from)))
  const j = Math.min(STEPS, Math.max(i + 1, Math.round(to)))
  return (sums[j] - sums[i]) / (j - i)
}
