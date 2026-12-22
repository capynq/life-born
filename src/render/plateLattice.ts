import { hash32 } from '../sim/rng'
import {
  BELT_OFFSET,
  BELT_RAGGED,
  DERELICT_HOLES,
  ICO_CORNERS,
  ICO_FACES,
  LAMP_SHARE,
  LAYOUT_CAP,
  MAP_EDGE_BITS,
  MAP_EDGE_SCALE,
  MAP_EDGE_STEPS,
  MAP_H,
  MAP_W,
  PLATE_LATTICE_F,
  PLATE_NEIGHBOUR_RAD,
  type Vec,
} from './plates.constants'

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296

function unit(x: number, y: number, z: number): Vec {
  const l = Math.hypot(x, y, z)
  return [x / l, y / l, z / l]
}

function dot(a: Vec, b: Vec): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function cellsOf(steps: number): Vec[] {
  const corners = ICO_CORNERS.map((c) => unit(...c))
  const out: Vec[] = []
  for (const [a, b, c] of ICO_FACES) {
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps - i; j++) {
        const k = steps - i - j
        const at = (q: 0 | 1 | 2): number => corners[a][q] * i + corners[b][q] * j + corners[c][q] * k
        const v = unit(at(0), at(1), at(2))
        if (!out.some((o) => dot(o, v) > 0.9999)) {
          out.push(v)
        }
      }
    }
  }
  return out
}

/* The plates' middles as unit vectors, Y the structure's axis. */
export const CELLS: readonly Vec[] = cellsOf(PLATE_LATTICE_F)
export const NEIGHBOURS: readonly (readonly number[])[] = CELLS.map((c, k) => CELLS.flatMap((o, j) => (j !== k && dot(c, o) > Math.cos(PLATE_NEIGHBOUR_RAD) ? [j] : [])))
/* The cell opposite each cell: the lattice is its own mirror through the centre. */
export const ANTIPODE: Uint8Array = Uint8Array.from(CELLS, (c) => CELLS.findIndex((o) => dot(c, o) < -0.9999))

/* Which plate each point of the sphere is in and how far it is from the seam, as a latitude and longitude map (plates.constants.ts packs a texel). Built a row at a time: the nearest cell is walked to from the last texel's, and the lower half is the upper one's mirror through the centre. */
export class PlateMap {
  readonly texels = new Uint16Array(MAP_W * MAP_H)
  private row = 0
  private last = 0

  get ready(): boolean {
    return this.row >= MAP_H / 2
  }

  step(rows: number): void {
    for (let n = 0; n < rows && !this.ready; n++) {
      this.bakeRow(this.row++)
    }
  }

  private bakeRow(y: number): void {
    const lat = ((y + 0.5) / MAP_H - 0.5) * Math.PI
    const flat = Math.cos(lat)
    const Y = Math.sin(lat)
    for (let x = 0; x < MAP_W; x++) {
      const lon = ((x + 0.5) / MAP_W) * TAU
      const X = flat * Math.cos(lon)
      const Z = flat * Math.sin(lon)
      let best = this.last
      let bestDot = CELLS[best][0] * X + CELLS[best][1] * Y + CELLS[best][2] * Z
      let second = -1
      for (let moved = true; moved; ) {
        moved = false
        second = -1
        const from = best
        for (const k of NEIGHBOURS[from]) {
          const c = CELLS[k]
          const d = c[0] * X + c[1] * Y + c[2] * Z
          if (d > bestDot) {
            bestDot = d
            best = k
            moved = true
          } else if (d > second) {
            second = d
          }
        }
      }
      this.last = best
      const edge = (Math.acos(Math.min(1, second)) - Math.acos(Math.min(1, bestDot))) / 2
      const step = Math.min(MAP_EDGE_STEPS - 1, Math.floor(edge * MAP_EDGE_SCALE))
      this.texels[y * MAP_W + x] = (best << MAP_EDGE_BITS) | step
      this.texels[(MAP_H - 1 - y) * MAP_W + ((x + MAP_W / 2) % MAP_W)] = (ANTIPODE[best] << MAP_EDGE_BITS) | step
    }
  }
}

/* What a star's own id fixes about its plates: the share of the build at which each is laid, two spreads of tone, whether it carries a lamp, and whether a derelict has lost it. */
export interface PlateLayout {
  rank: Float32Array
  toneOut: Float32Array
  toneIn: Float32Array
  lamp: Uint8Array
  lost: Uint8Array
}

const layouts = new Map<number, PlateLayout>()

export function hasLayout(seed: number): boolean {
  return layouts.has(seed)
}

/* The plates in the order they are laid: a belt round the equator first, then toward both poles, with a ragged edge. */
export function layoutOf(seed: number): PlateLayout {
  const kept = layouts.get(seed)
  if (kept !== undefined) {
    return kept
  }
  const n = CELLS.length
  const roll = (salt: number): ((k: number) => number) => {
    const base = hash32(seed, salt)
    return (k) => hash32(base, k) * UNIT
  }
  const ragged = roll(0x91)
  const toneOut = roll(0x3c)
  const toneIn = roll(0x3d)
  const lamp = roll(0x77)
  const lost = roll(0xdead)
  const order = CELLS.map((c, k) => ({ k, at: Math.abs(c[1] + BELT_OFFSET) + BELT_RAGGED * ragged(k) })).sort((a, b) => a.at - b.at || a.k - b.k)
  const rank = new Float32Array(n)
  order.forEach(({ k }, i) => {
    rank[k] = (i + 0.5) / n
  })
  const made: PlateLayout = {
    rank,
    toneOut: Float32Array.from(CELLS, (_, k) => toneOut(k) - 0.5),
    toneIn: Float32Array.from(CELLS, (_, k) => toneIn(k) - 0.5),
    lamp: Uint8Array.from(CELLS, (_, k) => (lamp(k) < LAMP_SHARE ? 1 : 0)),
    lost: Uint8Array.from(CELLS, (_, k) => (lost(k) < DERELICT_HOLES ? 1 : 0)),
  }
  if (layouts.size >= LAYOUT_CAP) {
    layouts.delete(layouts.keys().next().value ?? seed)
  }
  layouts.set(seed, made)
  return made
}
