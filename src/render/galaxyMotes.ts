import { hash32 } from '../sim/rng'
import { BODY_TABLE, CROWD, MOTE, MOTE_COARSEST, MOTE_IN_PX, MOTE_MARGIN, MOTE_SALT, MOTES_OLD, MOTES_YOUNG } from './galaxyBody.constants'
import { blueOf, planeMapOf, type BodyLayer, type PlaneMap } from './galaxyBody'
import { PEAK, PEAKS, readTable, TABLE_SCALE } from './galaxyBodyTable'
import { crowdAt, type Crowd } from './galaxyCrowd'
import type { Framebuffer } from './framebuffer'
import { EXTENT } from './galaxyForm.constants'
import { mix, smooth } from './galaxyShape'
import { C } from './palette'

export interface MoteLook {
  cx: number
  cy: number
  R: number
  turn: number
  share: number
  lit: number
  crowd: Crowd | null
}

/* What a set of points is strewn over: a square plane this many radii each way, how it lies on screen, and what its light is read from: a crowd of stars, or else the table of the form. */
interface Field {
  reach: number
  map: Pick<PlaneMap, 'ax' | 'ay' | 'bx' | 'by'>
  salt: number
  cells: Float32Array
  peaks: Float32Array
  crowd: Crowd | null
  /* Whether the points of a crowd are blue. */
  young: boolean
}

/* The light at which each of the 1024 draws of a point lets it in, before the gain, and past them the light its brighter tones need: STEPS further on. */
const STEPS = MOTE.steps.map((s) => Math.round(s * 1024))
const NEEDS = Float64Array.from({ length: 1024 + STEPS[1] }, (_, k) => Math.pow(k / 1024, 1 / MOTE.power))

/* Whether an ink is one of the points' own or the empty sky: the points keep clear of anything else. */
const FAINT = new Uint8Array(256)
for (const ink of [C.void, ...MOTES_OLD, ...MOTES_YOUNG]) {
  FAINT[ink] = 1
}

const inTable = (v: number): number => v * TABLE_SCALE + BODY_TABLE / 2

const formField = (layer: BodyLayer, look: MoteLook): Field => ({ reach: EXTENT, map: planeMapOf(layer, look.R, look.turn, 1), salt: layer.spec.seed ^ MOTE_SALT, cells: layer.table.cells, peaks: layer.table.peaks, crowd: null, young: false })

const crowdField = (layer: BodyLayer, look: MoteLook, crowd: Crowd): Field => ({ reach: CROWD.span, map: { ax: 1 / look.R, ay: 0, bx: 0, by: 1 / look.R }, salt: ~layer.spec.seed ^ MOTE_SALT, cells: layer.table.cells, peaks: layer.table.peaks, crowd, young: blueOf(layer.spec) > 0.35 })

/* The faint points of a galaxy's body: single pixels at fixed places of its own plane, one a cell of a grid, denser where its light is. Zooming in opens the grid and a finer one comes in between, point by point, so they grow apart and never swim. They are laid on the empty sky alone, clear of anything real. Returns the points laid. */
export function drawMotes(fb: Framebuffer, layer: BodyLayer, look: MoteLook): number {
  const { crowd } = look
  const share = look.share * layer.weight
  const agree = crowd === null ? 1 : crowd.agree
  return strew(fb, formField(layer, look), look, share * agree) + (crowd === null ? 0 : strew(fb, crowdField(layer, look, crowd), look, share * (1 - agree)))
}

function strew(fb: Framebuffer, field: Field, look: MoteLook, share: number): number {
  if (share < 0.005) {
    return 0
  }
  let laid = 0
  for (let level = MOTE_COARSEST; ; level++) {
    const open = smooth(MOTE_IN_PX[0], MOTE_IN_PX[1], (2 * field.reach * look.R) / 2 ** level)
    if (open <= 0) {
      return laid
    }
    laid += drawLevel(fb, field, look, level, share * open)
  }
}

function drawLevel(fb: Framebuffer, field: Field, look: MoteLook, level: number, share: number): number {
  const { width, height, pixels } = fb
  const { cx, cy } = look
  const { map: m, reach, cells, peaks, crowd } = field
  const side = 2 ** level
  const size = (2 * reach) / side
  const det = m.ax * m.by - m.ay * m.bx
  const [ix, iy, jx, jy] = [m.by / det, -m.bx / det, -m.ay / det, m.ax / det]
  let a0 = Infinity
  let a1 = -Infinity
  let b0 = Infinity
  let b1 = -Infinity
  for (let k = 0; k < 4; k++) {
    const dx = (k & 1) * width - cx
    const dy = (k >> 1) * height - cy
    const a = dx * m.ax + dy * m.ay
    const b = dx * m.bx + dy * m.by
    a0 = Math.min(a0, a)
    a1 = Math.max(a1, a)
    b0 = Math.min(b0, b)
    b1 = Math.max(b1, b)
  }
  const i0 = Math.max(0, Math.floor((a0 + reach) / size))
  const i1 = Math.min(side - 1, Math.floor((a1 + reach) / size))
  const j0 = Math.max(0, Math.floor((b0 + reach) / size))
  const j1 = Math.min(side - 1, Math.floor((b1 + reach) / size))
  const salt = hash32(field.salt, level)
  const gain = MOTE.gain * mix(1, MOTE.lit, look.lit) * share
  const lift = Math.pow(gain, 1 / MOTE.power)
  const crowdNeed = CROWD.light * lift
  let laid = 0
  /* The block of the table is looked up in place: numbers handed to a call for every point are garbage by the hundred kilobytes a frame. */
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const h = hash32(salt, j * side + i)
      const draw = (h >>> 16) & 1023
      const a = -reach + (i + (h & 255) / 256) * size
      const b = -reach + (j + ((h >>> 8) & 255) / 256) * size
      if (crowd === null) {
        const p = Math.floor((a * TABLE_SCALE + BODY_TABLE / 2 - 0.5) / PEAK)
        const q = Math.floor((b * TABLE_SCALE + BODY_TABLE / 2 - 0.5) / PEAK)
        if (p < 0 || q < 0 || p >= PEAKS || q >= PEAKS || NEEDS[draw] >= peaks[q * PEAKS + p] * lift) {
          continue
        }
      } else if (NEEDS[draw] >= crowdNeed) {
        continue
      }
      const x = Math.floor(cx + a * ix + b * jx)
      const y = Math.floor(cy + a * iy + b * jy)
      if (x < 0 || y < 0 || x >= width || y >= height || pixels[y * width + x] !== C.void) {
        continue
      }
      const old = crowd === null ? readTable(cells, inTable(a), inTable(b), 0) : 0
      const fresh = crowd === null ? readTable(cells, inTable(a), inTable(b), 2) : 0
      const still = crowd === null ? readTable(cells, inTable(a), inTable(b), 3) : 0
      const there = crowd === null ? Math.max(old, fresh) + still : crowdAt(crowd, a, b)
      if (NEEDS[draw] >= there * lift || !isClear(pixels, width, height, x, y)) {
        continue
      }
      /* The first to come in are the brightest, so a point fades in through the tones. */
      const light = there * lift
      const ramp = field.young || fresh > old + still ? MOTES_YOUNG : MOTES_OLD
      pixels[y * width + x] = ramp[light > NEEDS[draw + STEPS[1]] ? 2 : light > NEEDS[draw + STEPS[0]] ? 1 : 0]
      laid++
    }
  }
  return laid
}

function isClear(pixels: Uint8Array, width: number, height: number, x: number, y: number): boolean {
  for (let v = Math.max(0, y - MOTE_MARGIN); v <= Math.min(height - 1, y + MOTE_MARGIN); v++) {
    for (let u = Math.max(0, x - MOTE_MARGIN); u <= Math.min(width - 1, x + MOTE_MARGIN); u++) {
      if (FAINT[pixels[v * width + u]] === 0) {
        return false
      }
    }
  }
  return true
}
