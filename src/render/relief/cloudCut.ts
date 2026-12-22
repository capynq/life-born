import { recolour, SKIPPED } from '../../surface/look'
import type { Climate, Surface } from '../../surface/types'
import { CLOUD_RAMP, COVER_MID, CUT, CUT_ALL, CUT_COLS, CUT_PER_COVER, CUT_ROWS, DRY_TO, HEAT_CUT, NO_CLOUD, SKIES, WET_FROM } from './cloud.constants'
import type { Air } from './air.constants'
import { cloudGround } from './cloudGround'
import type { Bake } from './groundBake'
import { ramp01 } from './groundGrid'
import { starTintOf } from './reliefRamps'

/* What the open sky of a world is drawn from: the map of its clouds, how thick a cloud must be to show over each spot of the ground, and the clouds' own colours. */
export interface SkyLook {
  bake: Bake
  cut: Uint8Array
  ramp: Uint8Array
}

/* What the sky asks of each ground a picture shows. */
export interface SkySide {
  surface: Surface
  drift: Float32Array | null
  air: Air | null
}

const NO_TINT = { rgb: [0, 0, 0], amount: 0 } as const

function layoutOf(surface: Surface): (typeof SKIES)[keyof typeof SKIES] {
  switch (surface.kind ?? surface.cls) {
    case 'ocean':
      return SKIES.ocean
    case 'desert':
      return SKIES.desert
    case 'frozen':
      return SKIES.frozen
    default:
      return SKIES.land
  }
}

/* The rain on each cell and those beside it, so no cell of the map shows in the sky. */
function calmRain(rain: Float32Array, cols: number, rows: number): Float32Array {
  const across = new Float32Array(rain.length)
  const out = new Float32Array(rain.length)
  for (let r = 0; r < rows; r++) {
    const at = r * cols
    for (let c = 0; c < cols; c++) {
      across[at + c] = (rain[at + ((c + cols - 1) % cols)] + 2 * rain[at + c] + rain[at + ((c + 1) % cols)]) / 4
    }
  }
  for (let r = 0; r < rows; r++) {
    const up = Math.max(0, r - 1) * cols
    const at = r * cols
    const down = Math.min(rows - 1, r + 1) * cols
    for (let c = 0; c < cols; c++) {
      out[at + c] = (across[up + c] + 2 * across[at + c] + across[down + c]) / 4
    }
  }
  return out
}

/* Whether clouds can stand over a ground: no cloud deck lies over it, and it has air. */
function isOpen({ drift, air }: SkySide): boolean {
  return drift === null && air !== null
}

/* How thick a cloud must be to show, over each spot of the ground: it stays with the ground while the clouds pass, so they thin out over a desert and gather again past it. Through a change they gather over the cells that have opened. */
export function cutOf({ cols, rows }: Surface, climate: Climate, sides: readonly SkySide[], pick: Uint8Array | null): Uint8Array {
  const kinds = sides.map((side) => {
    const { cover, dry } = layoutOf(side.surface)
    return { base: isOpen(side) ? CUT - CUT_PER_COVER * (cover - COVER_MID) + HEAT_CUT * (climate.heat ?? 0) : NO_CLOUD, dry }
  })
  const need = calmRain(climate.precip, cols, rows).map((wet, cell) => {
    const { base, dry } = kinds[pick === null ? 0 : pick[cell]]
    return base + dry * (1 - ramp01(DRY_TO, WET_FROM, wet))
  })
  const out = new Uint8Array(CUT_COLS * CUT_ROWS)
  for (let y = 0; y < CUT_ROWS; y++) {
    const fr = Math.min(rows - 1, Math.max(0, ((y + 0.5) / CUT_ROWS) * rows - 0.5))
    const r0 = Math.floor(fr)
    const tr = fr - r0
    const a = r0 * cols
    const b = Math.min(rows - 1, r0 + 1) * cols
    for (let x = 0; x < CUT_COLS; x++) {
      const fc = ((x + 0.5) / CUT_COLS) * cols - 0.5
      const c0 = Math.floor(fc)
      const tc = fc - c0
      const p = (c0 + cols) % cols
      const q = (c0 + 1) % cols
      const top = need[a + p] * (1 - tc) + need[a + q] * tc
      const low = need[b + p] * (1 - tc) + need[b + q] * tc
      out[y * CUT_COLS + x] = Math.min(CUT_ALL, Math.max(1, top * (1 - tr) + low * tr))
    }
  }
  return out
}

function rampOf(climate: Climate): Uint8Array {
  const gain = starTintOf(climate.tint)
  return Uint8Array.from(CLOUD_RAMP, (ink, step) => (gain === null || step === 0 || SKIPPED.has(ink) ? ink : recolour(ink, NO_TINT, 0, 0, gain)))
}

const bakes = new WeakMap<Surface, Bake>()

function bakeOf(surface: Surface): Bake {
  let bake = bakes.get(surface)
  if (bake === undefined) {
    const { seed } = surface
    bake = { key: `sky:${seed}`, maker: () => cloudGround(seed) }
    bakes.set(surface, bake)
  }
  return bake
}

export function skyOf(surface: Surface, climate: Climate, sides: readonly SkySide[], pick: Uint8Array | null): SkyLook | null {
  return sides.some(isOpen) ? { bake: bakeOf(surface), cut: cutOf(surface, climate, sides, pick), ramp: rampOf(climate) } : null
}
