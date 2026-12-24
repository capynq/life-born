import type { PaintLayer } from '../../surface/overlay'
import type { Climate, Surface } from '../../surface/types'
import { ringInto, ringOuterE, ringPass } from '../closeGlobeRing'
import { blankShading } from '../closeGlobeShade'
import { blit, ensureSprite, newSpriteBuffers } from '../closeGlobeSprite'
import { buildTable, type SpriteTable } from '../closeGlobeTable'
import type { Framebuffer } from '../framebuffer'
import { cellCodesFor } from '../globeDetail'
import { DEFAULT_TILT, globeLightInto, TAU, type GlobeLight } from '../globeLight'
import type { GlobeOptions } from '../globe'
import { fieldsLayerOf } from '../towns/townFields'
import { TownGlow } from '../towns/townGlow'
import { townSitesOf } from '../towns/townSites'
import { stampTowns } from '../towns/townStamp'
import type { WorldMap } from '../worldMap'
import { skyStep, turnsOfStep } from './cloudClock'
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
const glow = new TownGlow()

interface Codes {
  surface: Surface
  fields: PaintLayer | null
  codes: Uint8Array
}

/* One for each river floor, so a card and a strip that show the same world side by side do not push each other out. */
const codesOf = new WeakMap<object, Map<number, Codes>>()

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
function codesFor(surface: Surface, climate: Climate | undefined, R: number, map: WorldMap | null): Uint8Array {
  const floor = RIVER_FLOORS.find((step) => R >= step.from)?.floor ?? 1
  const by = climate ?? surface
  const fields = fieldsLayerOf(surface, climate, map)
  let kept = codesOf.get(by)
  if (kept === undefined) {
    kept = new Map()
    codesOf.set(by, kept)
  }
  const hit = kept.get(floor)
  if (hit !== undefined && hit.surface.terrain === surface.terrain && hit.fields === fields) {
    return hit.codes
  }
  const wide = climate === undefined ? undefined : { ...climate, river: climate.river.map((order) => (order >= floor ? order : 0)) }
  const codes = cellCodesFor(surface, wide)
  fields?.code.forEach((paint, cell) => {
    codes[cell] = paint > 0 ? paint - 1 : codes[cell]
  })
  kept.set(floor, { surface, fields, codes })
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
  const map = opts.map !== undefined && opts.map !== null && opts.map.land.cols === surface.cols && opts.map.land.rows === surface.rows ? opts.map : null
  s.code = codesFor(surface, climate, R, map)
  const step = skyStep(opts.sky ?? 0, R)
  s.clouds = opts.clouds ?? true
  s.cloudTurns = turnsOfStep(step, R)
  s.cloudRide = -step
  s.heat = climate?.heat ?? 0
  s.splash = surface.splash
  s.glow = surface.glow
  driftAt(s.drift, opts.drift ?? 0, R)
  ringInto(s, ring)
  ensureSprite(sprite, Math.ceil(2 * Math.max(half, halfY)))
  shadeRelief(table, s, look, view, sprite)
  const towns = opts.towns === false ? null : townSitesOf(climate, map, surface.cols, surface.rows, surface.seed)
  const colony = opts.towns === false ? undefined : opts.colony
  const built = { s, buf: sprite, half, halfY, clouds: s.clouds && look.sky !== null ? view.clouds : null }
  glow.clear()
  if (towns !== null) {
    stampTowns({ ...built, glow }, towns, 0, 1)
  }
  colony?.draw(built)
  if (ring !== null) {
    ringPass(ring, R, half, s, sprite, halfY)
  }
  blit(fb, ix, iy, sprite, emissive !== undefined)
  opts.living?.layer.draw(fb, { surface, climate, look, ...opts.living, s, buf: sprite, half, halfY, ix, iy, clouds: view.clouds, sky: opts.sky, marked: opts.clouds === false })
  if (emissive !== undefined) {
    glow.shine(fb, sprite, ix, iy)
    colony?.shine(fb, sprite, ix, iy)
  }
}
