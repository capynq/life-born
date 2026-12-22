import { isCloudWorld } from '../../surface/morphPlan'
import { cloudCover } from '../../surface/weather'
import type { Climate, Surface } from '../../surface/types'
import { ringInto, ringOuterE, ringPass } from '../closeGlobeRing'
import { blankShading } from '../closeGlobeShade'
import { blit, ensureSprite, newSpriteBuffers } from '../closeGlobeSprite'
import { buildTable, type SpriteTable } from '../closeGlobeTable'
import type { Framebuffer } from '../framebuffer'
import { cellCodesFor } from '../globeDetail'
import { DEFAULT_DAY_LENGTH, DEFAULT_TILT, globeLightInto, TAU, type GlobeLight } from '../globeLight'
import type { GlobeOptions } from '../globe'
import { driftAt } from './deckDrift'
import { GroundView } from './groundView'
import { reliefLookOf } from './reliefLook'
import { shadeRelief } from './reliefShade'

/* A world drawn small and by itself (the card's portrait, the planet strip, the labs): the close-up's ground or cloud deck, light and rings, on the map's own cells. */
const TABLES_KEPT = 6
const RIVER_FLOORS = [
  { from: 80, floor: 1 },
  { from: 40, floor: 2 },
  { from: 0, floor: 4 },
] as const

const LIGHT: GlobeLight = { x: 0, y: 0, z: 0 }
const shading = blankShading()
const sprite = newSpriteBuffers()
const tables: SpriteTable[] = []
const whole = new GroundView()

interface Codes {
  surface: Surface
  floor: number
  codes: Uint8Array
}

const codesOf = new WeakMap<object, Codes>()

function tableFor(R: number, half: number, halfY: number, tilt: number): SpriteTable {
  const at = tables.findIndex((t) => t.R === R && t.half === half && t.halfY === halfY && t.tilt === tilt)
  const table = at < 0 ? buildTable(R, half, tilt, halfY) : tables.splice(at, 1)[0]
  tables.push(table)
  if (tables.length > TABLES_KEPT) {
    tables.shift()
  }
  return table
}

/* Each cell's shade, with only the rivers wide enough for a globe this size. */
function codesFor(surface: Surface, climate: Climate | undefined, R: number): Uint8Array {
  const floor = RIVER_FLOORS.find((step) => R >= step.from)?.floor ?? 1
  const by = climate ?? surface
  const hit = codesOf.get(by)
  if (hit !== undefined && hit.surface.terrain === surface.terrain && hit.floor === floor) {
    return hit.codes
  }
  const wide = climate === undefined ? undefined : { ...climate, river: climate.river.map((order) => (order >= floor ? order : 0)) }
  const codes = cellCodesFor(surface, wide)
  codesOf.set(by, { surface, floor, codes })
  return codes
}

export function drawSmallGlobe(fb: Framebuffer, emissive: Float32Array | undefined, cx: number, cy: number, R: number, surface: Surface, opts: GlobeOptions, climate: Climate | undefined): void {
  const look = reliefLookOf(surface, climate)
  const view = opts.ground ?? whole
  if (opts.ground === undefined) {
    view.settle(look, R)
  } else {
    view.update(look, R, true)
  }
  const tilt = opts.tilt ?? DEFAULT_TILT
  const ring = opts.rings === false ? null : surface.rings ?? null
  const reach = Math.ceil(ring === null ? R + 1 : Math.max(R + 1, ringOuterE(ring, R) * R)) + 1
  const half = reach + (cx - Math.floor(cx))
  const halfY = reach + (cy - Math.floor(cy))
  const table = tableFor(R, half, halfY, tilt)
  const light = globeLightInto(LIGHT, opts.lightDir, tilt, opts.axialTilt ?? 0, opts.season)
  const ix = Math.round(cx - half)
  const iy = Math.round(cy - halfY)
  const s = shading
  s.R = R
  s.lx = light.x
  s.ly = light.y
  s.lz = light.z
  s.viewCt = Math.cos(tilt)
  s.viewSt = Math.sin(tilt)
  s.phX = ix & 3
  s.phY = iy & 3
  s.rotTurns = opts.rotation / TAU
  s.W = s.cols = surface.cols
  s.H = s.rows = surface.rows
  s.code = codesFor(surface, climate, R)
  s.cloud = climate !== undefined && (opts.clouds ?? true) && !isCloudWorld(surface) ? cloudCover(surface, climate, opts.gameTime ?? 0, opts.dayLength ?? DEFAULT_DAY_LENGTH) : undefined
  s.heat = climate?.heat ?? 0
  s.splash = surface.splash
  s.glow = surface.glow
  driftAt(s.drift, opts.drift ?? 0, R)
  ringInto(s, ring)
  ensureSprite(sprite, Math.ceil(2 * Math.max(half, halfY)))
  shadeRelief(table, s, look, view, sprite)
  if (ring !== null) {
    ringPass(ring, R, half, s, sprite, halfY)
  }
  sprite.live = sprite.live && emissive !== undefined
  blit(fb, ix, iy, sprite)
}
