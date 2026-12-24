import { smoothstep } from './bangFx'
import { CALM_SHARE, FRONT_LIGHT, FRONT_PAST, FRONT_WIDTH, GAS, GAS_ALONG, GAS_BETWEEN, GAS_HEAT, PASS_FALL_S, PASS_FROM, PASS_REACH, PASS_RISE_S, PASS_S, STAR_LIGHT, STAR_LIGHT_SHARE } from './blastLight.constants'
import { LAMP_STEP } from './deathCells'
import { strandRow, strandsAt, type Strands } from './deathStrands'
import { BAYER4, bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'

const FIXED = 65536
const CELL = LAMP_STEP * LAMP_STEP
const LAMP_SHIFT = Math.log2(LAMP_STEP)
/* Less light than this shows on no pixel. */
const LEAST_LIT = Math.min(...BAYER4) / (GAS_BETWEEN + GAS_ALONG)

/* One row of the view, used again for each: its threads, and the fronts' and the stars' light on its cells. */
let strands = new Int32Array(0)
let lit = new Float32Array(0)
let glow = new Float32Array(0)

/* A blast whose light is passing: where its star is on the screen, its age, and how strong its light is here. */
export interface PassingBlast {
  sx: number
  sy: number
  age: number
  strength: number
}

/* The gas that shines: which threads, and the point of the screen they hang on. */
export interface ShiningGas {
  sx: number
  sy: number
  seed: number
}

/* A blast's front, from its star outwards in pixels. */
interface Front {
  sx: number
  sy: number
  strength: number
  peak: number
  wide: number
}

/* How far a blast is the light round the view, 0 to 1, and no longer a fire in it. */
export function passingShare(fullPx: number, halfDiagonal: number): number {
  return smoothstep(PASS_FROM[0], PASS_FROM[1], fullPx / halfDiagonal)
}

/* The soft rise and fall of its light. */
export function passingLight(age: number): number {
  return age <= 0 || age >= PASS_S ? 0 : smoothstep(0, PASS_RISE_S, age) * (1 - smoothstep(PASS_FALL_S, PASS_S, age))
}

/* How much of a blast's light is left this many times its own size away. */
export function passingNear(sizesAway: number): number {
  return 1 - smoothstep(PASS_REACH[0], PASS_REACH[1], sizesAway)
}

/* The light of blasts all round the view, on empty sky only and so behind everything. However many burn at once, together they are no brighter than one, and one gas shines for them all: it stands still while the fronts go by. Without gas only the soft light is laid. */
export function drawBlastLight(fb: Framebuffer, blasts: readonly PassingBlast[], gas: ShiningGas | null, calm: boolean): void {
  let all = 0
  for (const { strength } of blasts) {
    all += strength
  }
  if (all <= 0) {
    return
  }
  const { width, height } = fb
  const half = Math.hypot(width, height) / 2
  const most = 1 / Math.max(1, all)
  const fronts = blasts.map((blast) => frontOf(blast, width, height, most))
  const threads = gas === null ? null : strandsAt(half, gas.seed)
  const cells = Math.ceil(width / LAMP_STEP)
  if (strands.length < width) {
    strands = new Int32Array(width)
    lit = new Float32Array(cells)
    glow = new Float32Array(cells)
  }
  for (let y = 0; y < height; y += LAMP_STEP) {
    lit.fill(0, 0, cells)
    glow.fill(0, 0, cells)
    for (const front of fronts) {
      addFront(front, y + LAMP_STEP / 2, cells, STAR_LIGHT_SHARE * half, calm)
    }
    let first = cells
    let last = -1
    for (let i = 0; i < cells; i++) {
      fb.emit(i * LAMP_STEP, y, C.starPale, CELL * (FRONT_LIGHT * lit[i] + STAR_LIGHT * glow[i]))
      if (lit[i] > LEAST_LIT) {
        first = Math.min(first, i)
        last = i
      }
    }
    if (last >= 0 && gas !== null && threads !== null) {
      shineRows(fb, gas, threads, y, first * LAMP_STEP, Math.min(width, (last + 1) * LAMP_STEP))
    }
  }
}

function frontOf({ sx, sy, age, strength }: PassingBlast, width: number, height: number, most: number): Front {
  const half = Math.hypot(width, height) / 2
  const middle = Math.hypot(sx - width / 2, sy - height / 2)
  const from = Math.max(0, middle - half)
  const across = middle + half - from
  const at = -FRONT_PAST + (1 + 2 * FRONT_PAST) * (age / PASS_S)
  return { sx, sy, strength: strength * most, peak: from + across * at, wide: across * FRONT_WIDTH }
}

/* One blast's light on a row of cells. */
function addFront({ sx, sy, strength, peak, wide }: Front, y: number, cells: number, reach: number, calm: boolean): void {
  const dy = y - sy
  for (let i = 0; i < cells; i++) {
    const dx = i * LAMP_STEP + LAMP_STEP / 2 - sx
    const away = Math.sqrt(dx * dx + dy * dy)
    const off = (away - peak) / wide
    lit[i] += strength * (calm ? CALM_SHARE : Math.exp(-off * off))
    if (away < reach) {
      glow[i] += strength * (1 - away / reach) ** 2
    }
  }
}

/* The gas on one row of cells, from x0 to x1. */
function shineRows({ width, height, pixels }: Framebuffer, gas: ShiningGas, { octaves, share }: Strands, y: number, x0: number, x1: number): void {
  for (let line = y; line < Math.min(height, y + LAMP_STEP); line++) {
    strandRow(strands, octaves, share, x0 - gas.sx, line - gas.sy, x1 - x0)
    const row = line * width
    for (let x = x0; x < x1; x++) {
      if (pixels[row + x] !== C.void) {
        continue
      }
      const light = lit[x >> LAMP_SHIFT]
      const thread = Math.max(0, Math.min(1, strands[x - x0] / FIXED - 1))
      const grid = bayer(x, line)
      if (light * (GAS_BETWEEN + GAS_ALONG * thread) > grid) {
        pixels[row + x] = GAS[Math.min(GAS.length - 1, Math.floor(light * GAS_HEAT * thread + grid))]
      }
    }
  }
}
