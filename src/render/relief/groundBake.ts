import { isCloudWorld } from '../../surface/morphPlan'
import type { Surface } from '../../surface/types'
import type { DeckKind } from './deck.constants'
import { deckKindOf } from './deckPlan'
import { deckGround } from './groundDeck'
import { blankGrid, texelRad, type GroundGrid, type GroundMaker } from './groundGrid'
import { frozenGround } from './groundIce'
import { desertGround, landGround } from './groundLand'
import { lavaGround } from './groundLava'
import { rockGround } from './groundRock'
import { shellGround } from './groundShell'
import { WeighedStore } from './lru'
import { RowDirs } from './noiseField'

/* A world's ground, or the top of its cloud deck, at the widths a globe reads (LB-134), made from its seed and heights alone, never its climate, so a season or a new people leaves it be. One texel is one number: the feature in the low byte, then the slopes east and north (signed), then the glow. */
export const GROUND_WIDTHS: readonly number[] = [64, 128, 256, 512, 1024]

export type GroundKind = 'rock' | 'lava' | 'frozen' | 'shell' | 'desert' | 'land' | DeckKind

const LEVELS_KEPT_BYTES = 28 * 1024 * 1024
const JOBS_KEPT = 6
const POLE_CLIP = 0.12

/* One level of a ground, ready to be read. */
export interface GroundLevel {
  width: number
  texels: Int32Array
}

/* Anything made level by level in slices: a ground, a cloud deck, or the clouds above a ground. */
export interface Bake {
  key: string
  maker: () => GroundMaker
}

const levels = new WeighedStore<GroundLevel>(LEVELS_KEPT_BYTES)
const jobs = new Map<string, GroundJob>()

export function groundKindOf(surface: Surface): GroundKind {
  if (isCloudWorld(surface)) {
    return deckKindOf(surface)
  }
  switch (surface.kind ?? surface.cls) {
    case 'barren':
      return 'rock'
    case 'lava':
      return 'lava'
    case 'icy-ocean':
      return 'shell'
    case 'frozen':
      return 'frozen'
    case 'desert':
      return 'desert'
    default:
      return surface.atmosphere ? 'land' : 'desert'
  }
}

const MAKERS: Record<GroundKind, (surface: Surface) => GroundMaker> = { rock: rockGround, lava: lavaGround, frozen: frozenGround, shell: shellGround, desert: desertGround, land: landGround, gas: deckGround, hot: deckGround, ice: deckGround, haze: deckGround, smother: deckGround }

const bakes = new WeakMap<Surface, Bake>()
const heightKeys = new WeakMap<Float32Array, number>()

function heightKey(height: Float32Array): number {
  let h = heightKeys.get(height)
  if (h === undefined) {
    h = 0x811c9dc5
    for (const word of new Uint32Array(height.buffer, height.byteOffset, height.length)) {
      h = Math.imul(h ^ word, 0x01000193)
    }
    heightKeys.set(height, h)
  }
  return h
}

export function groundBakeOf(surface: Surface): Bake {
  let bake = bakes.get(surface)
  if (bake === undefined) {
    const kind = groundKindOf(surface)
    bake = { key: `${surface.seed}:${kind}:${heightKey(surface.height)}:${surface.seaLevel}:${surface.craters?.count ?? 0}`, maker: () => MAKERS[kind](surface) }
    bakes.set(surface, bake)
  }
  return bake
}

export function groundKey(surface: Surface): string {
  return groundBakeOf(surface).key
}

/* Steepness squeezed into a signed byte: gentle slopes in proportion, a cliff at the end of the scale. */
function squeeze(s: number): number {
  return Math.round((127 * s) / Math.sqrt(1 + s * s))
}

function packRow(g: GroundGrid, r: number, relief: number, out: Int32Array): void {
  const { width: W, height: H, h } = g
  const at = r * W
  const up = Math.max(0, r - 1) * W
  const down = Math.min(H - 1, r + 1) * W
  const k = relief / (2 * texelRad(W))
  const east = k / Math.max(POLE_CLIP, Math.sin(((r + 0.5) / H) * Math.PI))
  for (let x = 0; x < W; x++) {
    const e = squeeze((h[at + ((x + 1) & (W - 1))] - h[at + ((x - 1) & (W - 1))]) * east)
    const n = squeeze((h[up + x] - h[down + x]) * k)
    out[at + x] = g.feature[at + x] | ((e & 255) << 8) | ((n & 255) << 16) | (g.glow[at + x] << 24)
  }
}

/* The levels of one world made in order, a row at a time, each built on the one before. */
class GroundJob {
  private readonly steps: Generator<void>
  private readonly key: string
  private readonly maker: GroundMaker
  reached = 0

  constructor({ key, maker }: Bake) {
    this.key = key
    this.maker = maker()
    this.steps = this.run()
  }

  step(): void {
    this.steps.next()
  }

  private *run(): Generator<void> {
    for (const width of GROUND_WIDTHS) {
      const { maker } = this
      const grid = blankGrid(width)
      const dirs = new RowDirs(width)
      for (const field of maker.fields) {
        field.grow(width)
      }
      for (let r = 0; r < grid.height; r++) {
        dirs.row(r)
        for (const field of maker.fields) {
          field.row(r, dirs)
        }
        maker.row(grid, r, dirs)
        yield
      }
      for (const field of maker.fields) {
        field.done()
      }
      if (maker.stamp !== undefined) {
        yield* maker.stamp(grid)
      }
      const out = new Int32Array(grid.h.length)
      for (let r = 0; r < grid.height; r++) {
        packRow(grid, r, maker.relief, out)
        if (r % 4 === 3) {
          yield
        }
      }
      levels.set(`${this.key}:${width}`, { width, texels: out }, out.byteLength)
      this.reached = width
      yield
    }
  }
}

/* One more slice of the work toward a level; false once it is made. */
export function bakeStep(bake: Bake, width: number): boolean {
  const { key } = bake
  if (levels.has(`${key}:${width}`)) {
    return false
  }
  let job = jobs.get(key)
  if (job === undefined || job.reached >= width) {
    job = new GroundJob(bake)
  }
  jobs.delete(key)
  jobs.set(key, job)
  if (jobs.size > JOBS_KEPT) {
    jobs.delete(jobs.keys().next().value as string)
  }
  job.step()
  if (job.reached >= GROUND_WIDTHS[GROUND_WIDTHS.length - 1]) {
    jobs.delete(key)
  }
  return true
}

/* The level made now, all of it. */
export function wholeLevel(bake: Bake, width: number): GroundLevel {
  while (bakeStep(bake, width)) {
    continue
  }
  return levels.get(`${bake.key}:${width}`) as GroundLevel
}

/* The best level made so far for a globe that wants `width`: the finest no finer than that, or null. */
export function readyLevel(key: string, width: number): GroundLevel | null {
  for (let k = GROUND_WIDTHS.length - 1; k >= 0; k--) {
    const hit = GROUND_WIDTHS[k] <= width ? levels.get(`${key}:${GROUND_WIDTHS[k]}`) : undefined
    if (hit !== undefined) {
      return hit
    }
  }
  return null
}

export function bakeSlice(surface: Surface, width: number): boolean {
  return bakeStep(groundBakeOf(surface), width)
}

export function wholeGround(surface: Surface, width: number): GroundLevel {
  return wholeLevel(groundBakeOf(surface), width)
}

export function readyGround(surface: Surface, width: number): GroundLevel | null {
  return readyLevel(groundKey(surface), width)
}

export function clearGrounds(): void {
  levels.clear()
  jobs.clear()
}
