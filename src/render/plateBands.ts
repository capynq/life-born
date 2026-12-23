import { ANTIPODE } from './plateLattice'
import {
  BEVEL_LIFT,
  BEVEL_PX,
  FACE_FULL_R,
  FRAME,
  FRAME_SEAM_REACH,
  GROOVE_DROP,
  GROOVE_PX,
  HOLE,
  HOLE_LEVEL,
  INNER_DERELICT,
  INNER_GROOVE,
  INNER_SEAM,
  INNER_SEAM_REACH,
  LAMP_PX,
  MAP_EDGE_SCALE,
  MAP_EDGE_STEPS,
  PANEL_DROP,
  PANEL_PX,
  PLATE_BAND_BITS,
  PLATE_COUNT,
  RIM,
  RIM_SEAMS,
  SEAM,
  SEAM_PER_R,
  SEAM_PX,
  SEAM_SMALL,
  SOFT,
} from './plates.constants'

/* What a texel of the plate map means for the swarm aimed at, by its cell and band (cell << PLATE_BAND_BITS | bandAt[edge step]). Outside: two inks and how many of the 16 dither ranks take the second, as lo | hi << 8 | ranks << 16, or one of the marks SEAM, RIM, HOLE and FRAME (HOLE and under: no plate in the way). Inside, by the texel of the point opposite, which is what the far pass reads: the level before the fall toward the rim, HOLE_LEVEL where no plate stands. */
export const outside = new Int32Array(PLATE_COUNT << PLATE_BAND_BITS)
export const inside = new Float32Array(PLATE_COUNT << PLATE_BAND_BITS)
/* The band of each edge step: they change with the radius alone. */
export const bandAt = new Uint8Array(MAP_EDGE_STEPS + 1)

/* The bands a plate is shaded in from its seam to its middle, as the edge step each ends at. */
const ends = { seam: 0, wall: 0, rim: 0, bevel: 0, groove: 0, panelFrom: 0, panelTo: 0, lamp: 0, frame: 0 }
const starts = new Uint8Array(MAP_EDGE_STEPS + 1)

let outer: readonly number[] = []
let derelict = false
let detail = 0

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function packShade(ramp: readonly number[], level: number, soft: number): number {
  const s = Math.min(0.9999, Math.max(0, level)) * (ramp.length - 1)
  const i = Math.floor(s)
  const f = Math.min(1, Math.max(0, (s - i - 0.5) / soft + 0.5))
  return ramp[i] | (ramp[i + 1] << 8) | (Math.round(f * 16) << 16)
}

function stepAt(px: number, R: number): number {
  return Math.min(MAP_EDGE_STEPS, Math.max(0, Math.round((px / R) * MAP_EDGE_SCALE)))
}

/* Sets the bands of a swarm of radius R art px, with `ramp` its outside's inks and `detailed` how much of a big shell's detail it shows. */
export function placeBands(R: number, isDerelict: boolean, detailed: number, ramp: readonly number[]): void {
  outer = ramp
  derelict = isDerelict
  detail = detailed
  const seam = Math.min(SEAM_PX[1], Math.max(Math.min(SEAM_PX[0], R * SEAM_SMALL), R / SEAM_PER_R))
  ends.seam = stepAt(seam, R)
  ends.wall = stepAt(seam * INNER_SEAM_REACH, R)
  ends.rim = derelict ? ends.seam : stepAt(seam * mix(1, RIM_SEAMS, detail), R)
  ends.bevel = Math.max(ends.rim, stepAt(BEVEL_PX, R))
  ends.groove = Math.max(ends.rim, stepAt(GROOVE_PX, R))
  const face = Math.max(1, R / FACE_FULL_R)
  ends.panelFrom = stepAt(PANEL_PX[0] * face, R)
  ends.panelTo = stepAt(PANEL_PX[0] * face + PANEL_PX[1] - PANEL_PX[0], R)
  ends.lamp = stepAt(LAMP_PX * face, R)
  ends.frame = Math.max(1, stepAt(seam * FRAME_SEAM_REACH, R))
  starts.fill(0)
  starts[ends.seam] = starts[ends.wall] = starts[ends.rim] = starts[ends.bevel] = starts[ends.groove] = 1
  starts[ends.panelFrom] = starts[ends.panelTo] = starts[ends.lamp] = starts[ends.frame] = starts[MAP_EDGE_STEPS] = 1
  starts[0] = 0
  for (let e = 0, band = 0; e <= MAP_EDGE_STEPS; e++) {
    band += starts[e]
    bandAt[e] = band
  }
}

/* Gives plate k's edge steps from `from` to `to` (both ends of bands) one value. */
function fill(table: Int32Array | Float32Array, k: number, from: number, to: number, value: number): void {
  const row = k << PLATE_BAND_BITS
  for (let band = bandAt[from]; band < bandAt[to]; band++) {
    table[row + band] = value
  }
}

/* A plate that is not laid; with `framed` its bare frame stands. */
export function blankPlate(k: number, framed: boolean): void {
  fill(outside, k, 0, MAP_EDGE_STEPS, HOLE)
  fill(inside, ANTIPODE[k], 0, MAP_EDGE_STEPS, HOLE_LEVEL)
  if (framed) {
    fill(outside, k, 0, ends.frame, FRAME)
  }
}

export function shadePlate(k: number, face: number, wall: number, lamp: boolean): void {
  const w = ANTIPODE[k]
  const soft = mix(SOFT[0], SOFT[1], detail)
  fill(outside, k, ends.rim, MAP_EDGE_STEPS, packShade(outer, face, soft))
  fill(outside, k, 0, ends.seam, SEAM)
  fill(outside, k, ends.seam, ends.rim, RIM)
  fill(inside, w, ends.wall, MAP_EDGE_STEPS, wall)
  fill(inside, w, 0, ends.wall, INNER_SEAM - (derelict ? INNER_DERELICT : 0))
  if (detail === 0) {
    return
  }
  fill(outside, k, ends.rim, ends.bevel, packShade(outer, face + BEVEL_LIFT * detail, soft))
  fill(outside, k, ends.bevel, ends.groove, packShade(outer, face - GROOVE_DROP * detail, soft))
  fill(outside, k, ends.panelFrom, ends.panelTo, packShade(outer, face - PANEL_DROP * detail, soft))
  fill(inside, w, ends.bevel, ends.groove, wall - INNER_GROOVE * detail)
  if (lamp) {
    fill(outside, k, ends.lamp, MAP_EDGE_STEPS, derelict ? 0 : outer[4] | (outer[4] << 8))
  }
}
