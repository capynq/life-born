import { TERRAIN } from '../surface/terrain'
import { MODE } from '../systems/world/config'
import { NONE } from '../systems/world/config'
import { BAYER4 } from './dither'
import { C, PALETTE_RGB, PALETTE_SIZE } from './palette'
import { DIM_BG, DIM_KEEP, WAR_REDS } from './worldPaint.constants'
import { atWar, type WorldMap } from './worldMap'
import { COUNTRY_STEP, countryInk, UNCLAIMED_INK, WORLD_MARK } from './worldInk'
import type { WorldLook } from './way/worldWay'
import { warBand } from './worldWarBand'

/* The home world's views painted over a shaded globe (LB-124 W4), pixel by pixel on any palette picture: the close-up's sprite and the card's portrait each hand over a grid of land cells and light. Countries: every owned cell in its country's colour, shaded by the light and a little of the ground's relief, a one-pixel line where two countries meet (red where they fight) and where a country meets the sea or unclaimed land, red stripes in a narrow band where a war is fought (worldWarBand), devastation as scars, unclaimed land greyed and the sea one plain blue (life's blooms would read as land). An owned cell the picture draws as water (its globe moved off the land it was founded on, or a past map on today's land) keeps its country as a solid fill a step darker, inside the same lines, so no country vanishes (LB-130). On a globe too small for the coast line the fill is flat (no relief) and a dark line round each country is drawn on the sea or unclaimed side, so a country reads as a political colour without the line eating a small one. Cities: the whole globe dimmed, the sea darker and plain, so the towns and routes read. Natural paints nothing. Part way between two states of the world (WorldLook) the owners, stripes, scars and red lines are those it shows just then. */
export type WorldView = 'countries' | 'cities' | 'natural'

export interface PaintGrid {
  stride: number
  index: Uint8Array
  /* Per pixel: the land cell under it, -1 where the globe is not (or keeps its own colour, the atmosphere rim). */
  cell: Int32Array
  /* Per pixel: the light's dot with the surface (below 0 is night). */
  lit: Float32Array
  /* Scratch per pixel: the owner found (NONE for none). */
  owner: Uint8Array
  x0: number
  y0: number
  x1: number
  y1: number
  /* The ordered dither's phase, so a moving picture keeps its pattern on the screen. */
  phX: number
  phY: number
}

export interface PaintOptions {
  view: WorldView
  borders: boolean
  /* A country's line also where it meets the sea or unclaimed land: on a globe big enough that the line does not swallow a small country (COAST_R). */
  coast: boolean
  /* The terrain the picture drew, per land cell (null when its grid is not the land's): where it is water the sea is drawn plain, and an owned cell there is tinted. */
  terrain: Uint8Array | null
  look?: WorldLook | null
}

const NIGHT_EDGE = -0.06
const RELIEF = 0.2
/* The globe radius in pixels from which a country is outlined against the sea and unclaimed land. */
export const COAST_R = 48
/* The plain sea of the Countries view and the darker one of Cities, darkest to lightest, picked by the picture's own brightness so the night side still reads; sea ice (the brightest water) keeps a pale step of its own. */
const SEA_HEX = ['#0b0e1a', '#0c1b3a', '#14386b', '#1f5f9e'] as const
const DIM_SEA_HEX = ['#05060b', '#0b0e1a', '#0c1b3a'] as const
const ICE_HEX = '#a9c7e0'
const DIM_ICE_HEX = '#3a4466'
const ICE_LUM = 170

function nearestArt(r: number, g: number, b: number, skip: readonly number[] = []): number {
  let best = 0
  let bestD = Infinity
  for (let c = 0; c < PALETTE_SIZE; c++) {
    if (skip.includes(c)) {
      continue
    }
    const dr = PALETTE_RGB[c * 3] - r
    const dg = PALETTE_RGB[c * 3 + 1] - g
    const db = PALETTE_RGB[c * 3 + 2] - b
    const d = dr * dr + dg * dg + db * db
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return best
}

interface Tables {
  grey: Uint8Array
  sea: Uint8Array
  dimLand: Uint8Array
  dimNight: Uint8Array
  dimSea: Uint8Array
  lum: Float32Array
}

function rampOf(hex: readonly string[]): number[] {
  return hex.map((h) => nearestArt(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)))
}

const stepIn = (ramp: readonly number[], y: number, gain: number): number => ramp[Math.min(ramp.length - 1, Math.floor((y / 255) * gain * ramp.length))]

let tables: Tables | null = null

/* Per palette colour: its unclaimed grey, its plain sea, its dimmed land and sea for the Cities view, and its brightness. */
function tablesOf(): Tables {
  if (tables !== null) {
    return tables
  }
  const n = PALETTE_RGB.length / 3
  const grey = new Uint8Array(n)
  const sea = new Uint8Array(n)
  const dimLand = new Uint8Array(n)
  const dimNight = new Uint8Array(n)
  const dimSea = new Uint8Array(n)
  const lum = new Float32Array(n)
  const seaRamp = rampOf(SEA_HEX)
  const dimSeaRamp = rampOf(DIM_SEA_HEX)
  const [ice, dimIce] = rampOf([ICE_HEX, DIM_ICE_HEX])
  for (let i = 0; i < n; i++) {
    const r = PALETTE_RGB[i * 3]
    const g = PALETTE_RGB[i * 3 + 1]
    const b = PALETTE_RGB[i * 3 + 2]
    const y = (r + g + b) / 3
    lum[i] = y / 255
    grey[i] = stepIn(UNCLAIMED_INK, y, 1.6)
    sea[i] = y >= ICE_LUM ? ice : stepIn(seaRamp, y, 2.2)
    const skip = i === C.lava || i === C.starRed ? [] : WAR_REDS
    const dimmed = (keep: number): number => nearestArt(r * keep + DIM_BG[0] * (1 - keep), g * keep + DIM_BG[1] * (1 - keep), b * keep + DIM_BG[2] * (1 - keep), skip)
    dimLand[i] = dimmed(DIM_KEEP.day)
    dimNight[i] = dimmed(DIM_KEEP.night)
    dimSea[i] = y >= ICE_LUM ? dimIce : stepIn(dimSeaRamp, y, 2.2)
  }
  tables = { grey, sea, dimLand, dimNight, dimSea, lum }
  return tables
}

function isWater(t: number): boolean {
  return t === TERRAIN.deepWater || t === TERRAIN.shallowWater
}

/* Per land cell, how the picture draws it: GROUND, SEA (water nobody owns, or water an owner is tinted over), or SHELF (water that holds its owner: the shallows of a shelf world). Under the ice everything is ground. */
export const DRAWN = { ground: 0, sea: 1, shelf: 2 } as const

function drawnAs(map: WorldMap, terrain: Uint8Array | null, cell: number): number {
  if (terrain === null || map.land.mode === MODE.under || !isWater(terrain[cell])) {
    return DRAWN.ground
  }
  return map.land.mode === MODE.shelf && terrain[cell] !== TERRAIN.deepWater ? DRAWN.shelf : DRAWN.sea
}

/* The country's own step under it, a step darker where the picture draws water. */
function wetStep(step: number): number {
  return Math.max(COUNTRY_STEP.night, step - 1)
}

/* Whether a pixel nobody owns touches one a country owns: the dark line round a country on a small globe. */
function besideOwned(grid: PaintGrid, k: number, x: number, y: number): boolean {
  const { owner, stride } = grid
  return (x > grid.x0 && owner[k - 1] !== NONE) || (x < grid.x1 && owner[k + 1] !== NONE) || (y > grid.y0 && owner[k - stride] !== NONE) || (y < grid.y1 && owner[k + stride] !== NONE)
}

function fillStep(lit: number, lum: number, b: number, relief = RELIEF): number {
  if (lit <= NIGHT_EDGE) {
    return COUNTRY_STEP.night
  }
  if (lit <= 0) {
    return b < (lit - NIGHT_EDGE) / -NIGHT_EDGE ? COUNTRY_STEP.dusk : COUNTRY_STEP.night
  }
  const t = lit * 1.15 + (lum - 0.42) * relief
  const s = t < 0.16 ? 0 : t < 0.5 ? 1 : 2
  const f = s === 0 ? t / 0.16 : s === 1 ? (t - 0.16) / 0.34 : 1
  const up = s < 2 && f > 0.7 && b < (f - 0.7) / 0.3 ? 1 : 0
  return COUNTRY_STEP.dusk + s + up
}

const drawn = new WeakMap<WorldMap, { terrain: Uint8Array | null; kind: Uint8Array }>()

/* Per land cell: how the picture draws it (DRAWN), built once per map and terrain. */
export function drawnCells(map: WorldMap, terrain: Uint8Array | null): Uint8Array {
  const kept = drawn.get(map)
  if (kept !== undefined && kept.terrain === terrain) {
    return kept.kind
  }
  const kind = new Uint8Array(map.ownerCell.length)
  for (let c = 0; c < kind.length; c++) {
    kind[c] = drawnAs(map, terrain, c)
  }
  drawn.set(map, { terrain, kind })
  return kind
}

/* Whether a pixel touches a globe pixel nobody owns (the sea, unclaimed land): a country's outer line. */
function lineAt(grid: PaintGrid, k: number, x: number, y: number): boolean {
  const { cell, owner, stride } = grid
  return (
    (x > grid.x0 && owner[k - 1] === NONE && cell[k - 1] >= 0) ||
    (x < grid.x1 && owner[k + 1] === NONE && cell[k + 1] >= 0) ||
    (y > grid.y0 && owner[k - stride] === NONE && cell[k - stride] >= 0) ||
    (y < grid.y1 && owner[k + stride] === NONE && cell[k + stride] >= 0)
  )
}

/* `owned`: the caller has already filled the grid's owner per pixel (NONE off the globe). */
export function paintWorld(grid: PaintGrid, map: WorldMap, o: PaintOptions, owned = false): void {
  const t = tablesOf()
  const { stride, index, cell, lit, owner } = grid
  const terrain = o.terrain
  const cellRegion = map.land.cellRegion
  const kind = drawnCells(map, terrain)
  if (!owned) {
    const owners = o.look?.owners ?? map.ownerCell
    for (let y = grid.y0; y <= grid.y1; y++) {
      for (let x = grid.x0; x <= grid.x1; x++) {
        const k = y * stride + x
        const c = cell[k]
        owner[k] = c < 0 ? NONE : owners[c]
      }
    }
  }
  if (o.view === 'cities') {
    for (let y = grid.y0; y <= grid.y1; y++) {
      for (let x = grid.x0; x <= grid.x1; x++) {
        const k = y * stride + x
        const c = cell[k]
        if (c >= 0) {
          index[k] = kind[c] === DRAWN.sea ? t.dimSea[index[k]] : (lit[k] > 0 ? t.dimLand : t.dimNight)[index[k]]
        }
      }
    }
    return
  }
  const look = o.look ?? null
  const colour = look?.colour ?? map.colour
  const inkBase = new Int32Array(256)
  for (let id = 0; id < 256; id++) {
    inkBase[id] = countryInk(colour[id], 0)
  }
  const solo = look?.solo ?? null
  if (solo?.includes(1) ?? map.alive === 1) {
    paintSolo(grid, map, o, inkBase, kind)
    if (solo?.includes(0) !== true) {
      return
    }
  }
  const grey = t.grey
  const lumOf = t.lum
  const band = look?.band ?? warBand(map).cells
  const devast = look?.devast ?? map.devast
  const borders = o.borders
  const frontInk = WORLD_MARK.front
  const scar = WORLD_MARK.scar
  const phX = grid.phX
  const phY = grid.phY
  const relief = o.coast ? RELIEF : 0
  const rim = borders && !o.coast
  for (let y = grid.y0; y <= grid.y1; y++) {
    const row = y * stride
    const by = ((y + phY) & 3) << 2
    const by2 = (((y + phY) >> 1) & 3) << 2
    for (let x = grid.x0; x <= grid.x1; x++) {
      const k = row + x
      const c = cell[k]
      if (c < 0 || solo?.[c] === 1) {
        continue
      }
      const own = owner[k]
      const wet = kind[c] === DRAWN.sea
      if (own === NONE) {
        index[k] = rim && besideOwned(grid, k, x, y) ? WORLD_MARK.outline : wet ? t.sea[index[k]] : grey[index[k]]
        continue
      }
      const l = lit[k]
      const r = cellRegion[c]
      const step = fillStep(l, lumOf[index[k]], BAYER4[by | ((x + phX) & 3)], relief)
      let ink = inkBase[own] + (wet ? wetStep(step) : step)
      if (borders) {
        const right = x < grid.x1 ? owner[k + 1] : NONE
        const down = y < grid.y1 ? owner[k + stride] : NONE
        const other = right !== own && right !== NONE ? right : down !== own && down !== NONE ? down : NONE
        if (other !== NONE) {
          ink = (look === null ? atWar(map, own, other) : look.redAt(c, own, other)) ? frontInk : inkBase[own] + (l > 0 ? COUNTRY_STEP.edge : COUNTRY_STEP.day)
        } else if (o.coast && lineAt(grid, k, x, y)) {
          ink = inkBase[own] + (l > 0 ? COUNTRY_STEP.edge : COUNTRY_STEP.day)
        } else if (band[c] === 1 && ((x + phX + y + phY) & 3) === 0) {
          ink = frontInk
        }
      }
      const harm = devast[r]
      if (harm > 0.05 && ink !== frontInk && BAYER4[by2 | (((x + phX) >> 1) & 3)] < harm * 0.6) {
        ink = scar
      }
      index[k] = ink
    }
  }
}

/* One living country (a world government, or a lone kingdom): a flat fill would hide the whole world, so the ground keeps its own colours under a light ordered tint of the country's colour, with the country's line where its land meets the sea or unclaimed land. Fronts, scars, unclaimed grey and the plain sea as for many countries. Where the picture draws its cells as water there is no ground to keep, so the country is a solid fill there: on the shallows a shelf world lives in, its own colour; on the sea, a step darker. */
const SOLO_TINT = 0.25

function paintSolo(grid: PaintGrid, map: WorldMap, o: PaintOptions, inkBase: Int32Array, kind: Uint8Array): void {
  const t = tablesOf()
  const { stride, index, cell, lit, owner } = grid
  const cellRegion = map.land.cellRegion
  const band = o.look?.band ?? warBand(map).cells
  const devast = o.look?.devast ?? map.devast
  const solo = o.look?.solo
  const { phX, phY } = grid
  for (let y = grid.y0; y <= grid.y1; y++) {
    const by = ((y + phY) & 3) << 2
    const by2 = (((y + phY) >> 1) & 3) << 2
    for (let x = grid.x0; x <= grid.x1; x++) {
      const k = y * stride + x
      const c = cell[k]
      if (c < 0 || solo?.[c] === 0) {
        continue
      }
      const own = owner[k]
      const wet = kind[c] === DRAWN.sea
      const shelf = kind[c] === DRAWN.shelf
      const lum = t.lum[index[k]]
      if (own === NONE || wet) {
        index[k] = wet ? t.sea[index[k]] : t.grey[index[k]]
      }
      if (own === NONE) {
        continue
      }
      const r = cellRegion[c]
      const b = BAYER4[by | ((x + phX) & 3)]
      let ink = -1
      if (o.borders && lineAt(grid, k, x, y)) {
        ink = inkBase[own] + (lit[k] > 0 ? COUNTRY_STEP.edge : COUNTRY_STEP.day)
      } else if (o.borders && band[c] === 1 && ((x + phX + y + phY) & 3) === 0) {
        ink = WORLD_MARK.front
      } else if (wet) {
        ink = inkBase[own] + wetStep(fillStep(lit[k], lum, b, 0))
      } else if (shelf) {
        ink = inkBase[own] + fillStep(lit[k], lum, b, 0)
      } else if (b < SOLO_TINT) {
        ink = inkBase[own] + fillStep(lit[k], lum, b / SOLO_TINT)
      }
      const harm = devast[r]
      if (harm > 0.05 && ink !== WORLD_MARK.front && BAYER4[by2 | (((x + phX) >> 1) & 3)] < harm * 0.6) {
        ink = WORLD_MARK.scar
      }
      if (ink >= 0) {
        index[k] = ink
      }
    }
  }
}
