import { hash32 } from '../../sim/rng'
import { ERA, PURPOSE } from '../../systems/world/config'
import { bayer } from '../dither'
import type { LotWay } from '../way/lotWay'
import { drawBuilding } from './buildings'
import { drawDeep } from './deep'
import { CORE_FRAME, sameFrame, type CloserFrame } from './frame'
import { buildGround, extendGround, GROUND, paintGround, type Ground } from './ground'
import { KIND, specOf } from './grammar'
import { drawLandmark, drawWalls, fieldRole } from './landmarks'
import { DISTRICT, layLots, lotsFor, makeLayers, STATUS, type Layers } from './layers'
import { resolveEvery4, ROLE, styleTable } from './palette'
import { ASPECT, buildPlan, distances, FOOT_D, FOOT_W, LOT_H, LOT_W, type Plan } from './plan'
import { drawRuin, ruinOverlay, isStill } from './ruins'
import { dot, inside, line, makePix, pixAt, rect, type Pix } from './sprites'
import { drawEdges } from './edges'
import { eraGround, eraSky } from './eras'
import { CAUSE, EDGE_ROWS, FAMILY, type CloserCity } from './types'

/* The Closer view (design 5.4 to 5.6): prepare builds the ground and the lot plan of a city once (cold, owned by the caller: a sheet keeps one per cell, the lab one per city); draw paints the city as it stands into a role buffer (hot); resolve turns the roles into RGBA by day or by night. Same record, same pixels. */
export interface CloserScene {
  seed: number
  family: number
  frame: CloserFrame
  /* The core's ground, which the plan and the lots read, and the same ground over the whole picture with its bare roles and each pixel's distance from the centre. */
  core: Ground
  ground: Ground
  base: Uint8Array
  dist: Float32Array
  plan: Plan
  layers: Layers
  pix: Pix
  /* Tops of the tall blocks drawn this frame (x, y, height), for sky bridges. */
  tops: number[]
  /* Whether a ruined lot was drawn this frame: only those cut pixels out for the ground to show. */
  broken: boolean
  /* Cold caches keyed by the city seed: the cut-away's backdrop (deep peoples), a ruin's growth noise and a drowned town's water mask, made on first need. */
  back: Uint8Array | null
  noise: Float32Array | null
  flood: Uint8Array | null
}

type Picture = Pick<CloserScene, 'frame' | 'ground' | 'base' | 'dist' | 'pix' | 'back' | 'noise' | 'flood'>

const EMPTY_BASE = new Uint8Array(0)
const EMPTY_DIST = new Float32Array(0)

/* Everything of a scene that has the picture's size. The cut-away of the deep peoples paints its own backdrop and reads no ground. */
function pictureOf(city: CloserCity, core: Ground, plan: Plan, frame: CloserFrame): Picture {
  const deep = city.family === FAMILY.deepglow
  const ground = deep || sameFrame(frame, CORE_FRAME) ? core : extendGround(core, city.site, frame)
  return { frame, ground, base: deep ? EMPTY_BASE : paintGround(city.site, ground), dist: deep ? EMPTY_DIST : distances(plan, frame), pix: makePix(frame), back: null, noise: null, flood: null }
}

/* `frameOf` gives the picture for a town whose centre is (cx, cy); the core alone when left out. */
export function prepareCloser(city: CloserCity, frameOf: (cx: number, cy: number) => CloserFrame = () => CORE_FRAME): CloserScene {
  const core = buildGround(city.site, city.family)
  const plan = buildPlan(core, city.seed, city.origin)
  return { seed: city.seed, family: city.family, core, plan, layers: makeLayers(plan.count), tops: [], broken: false, ...pictureOf(city, core, plan, frameOf(plan.cx, plan.cy)) }
}

/* Gives a scene a picture of another size (the window changed); the town in it stays as it is. */
export function reframeCloser(s: CloserScene, city: CloserCity, frame: CloserFrame): void {
  if (!sameFrame(s.frame, frame)) {
    Object.assign(s, pictureOf(city, s.core, s.plan, frame))
  }
}

/* Field reach beyond the built edge, by era: wide strips in the farming ages, little after the cities fill. */
const FIELD_REACH = [0, 26, 30, 30, 16, 6, 0, 0]

function lotSeed(city: CloserCity, k: number, plan: Plan): number {
  return hash32(city.seed, 1000 + plan.gy[k] * plan.cols + plan.gx[k])
}

function drawFields(s: CloserScene, city: CloserCity, era: number): void {
  const { pix, plan, ground, layers, dist } = s
  const reach = FIELD_REACH[era] * (city.purpose === PURPOSE.farming ? 1.7 : 1)
  const r0 = Math.max(4, (city.cause !== CAUSE.none ? layers.peakRadius : layers.radius) - 3)
  const r1 = r0 + reach
  if (reach <= 0 || layers.peak === 0) {
    return
  }
  const cause = city.cause
  const dry = city.blight === 2 || cause === CAUSE.starved || cause === CAUSE.plague || cause === CAUSE.ended || cause === CAUSE.dried
  const wild = cause === CAUSE.faded || cause === CAUSE.fall || cause === CAUSE.war
  const yMax = Math.min(pix.y1 - 1, Math.floor(plan.cy + r1 / ASPECT))
  const xMin = Math.max(pix.x0, Math.ceil(plan.cx - r1))
  const xMax = Math.min(pix.x1 - 1, Math.floor(plan.cx + r1))
  for (let y = Math.max(pix.y0, Math.ceil(plan.cy - r1 / ASPECT)); y <= yMax; y++) {
    for (let x = xMin; x <= xMax; x++) {
      const i = pixAt(pix, x, y)
      const d = dist[i]
      const g = ground.kind[i]
      if (d < r0 || d > r1 || (g !== GROUND.land && g !== GROUND.hill)) {
        continue
      }
      const edge = (d - r0) / Math.max(1, r1 - r0)
      if (edge > 0.7 && bayer(x, y) < (edge - 0.7) * 3) {
        continue
      }
      if (wild && bayer(x, y) < 0.55) {
        continue
      }
      pix.data[i] = fieldRole(x, y, city.seed, era, dry)
    }
  }
}

function drawStreets(s: CloserScene, city: CloserCity, era: number): void {
  const { pix, plan, layers, ground } = s
  const lots = city.cause !== CAUSE.none ? layers.peak : layers.now
  const dead = city.cause !== CAUSE.none
  const paved = era >= ERA.industrial && !dead
  const reach = (dead ? layers.peakRadius : layers.radius) + FIELD_REACH[era] * 0.8 + 6
  if (lots === 0 || era < ERA.villages) {
    return
  }
  const role = paved ? ROLE.road : ROLE.path
  for (let k = 0; k < plan.spokes.length; k++) {
    const a = plan.spokes[k]
    const n = Math.round(reach)
    for (let t = 3; t < n; t++) {
      const x = Math.round(plan.cx + Math.cos(a) * t)
      const y = Math.round(plan.cy + (Math.sin(a) * t) / 1.3)
      const o = pixAt(pix, x, y)
      if (!inside(pix, x, y) || ground.kind[o] <= GROUND.shallow) {
        continue
      }
      if (ground.kind[o] === GROUND.river) {
        pix.data[o] = era >= ERA.kingdoms ? ROLE.stone : ROLE.timber
        continue
      }
      pix.data[o] = dead && bayer(x, y) < 0.5 ? ROLE.moss : role
      if (era >= ERA.space && !dead && t % 2 === 0) {
        dot(pix, x, y + 1, ROLE.roadLine)
      }
    }
  }
  for (let k = 0; k < lots; k++) {
    if (layers.status[k] === STATUS.empty) {
      continue
    }
    const lotEra = layers.era[k]
    const x = plan.x[k]
    const y = plan.y[k]
    const organic = lotEra <= ERA.earlyModern
    const r = lotEra >= ERA.industrial && !dead ? ROLE.road : ROLE.path
    if (organic) {
      const u = hash32(city.seed, k * 7)
      if (u % 3 !== 0) {
        rect(pix, x - 1, y + FOOT_D, LOT_W, 1, r)
      }
      if (u % 5 === 0) {
        rect(pix, x + FOOT_W, y - 1, 1, LOT_H, r)
      }
    } else {
      rect(pix, x - 1, y + FOOT_D, LOT_W, 1, r)
      rect(pix, x + FOOT_W, y - 1, 1, LOT_H + 1, r)
      if (lotEra >= ERA.space && !dead) {
        dot(pix, x + 2, y + FOOT_D, ROLE.roadLine)
      }
    }
  }
}

/* The ground between buildings from the industrial age: soot, pavement, gardens, light plazas. */
const LOT_GROUND = [ROLE.road, ROLE.concreteD, ROLE.garden, ROLE.roadLine]

function isAnchor(s: CloserScene, k: number): number[] | null {
  const { plan, layers } = s
  if (layers.era[k] < ERA.interstellar || plan.gx[k] % 2 !== 0 || plan.gy[k] % 2 !== 0) {
    return null
  }
  const out: number[] = []
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    const gx = plan.gx[k] + dx
    const gy = plan.gy[k] + dy
    const j = gx < plan.cols && gy < plan.rows ? plan.grid[gy * plan.cols + gx] : -1
    if (j < 0 || layers.status[j] !== layers.status[k] || layers.era[j] < ERA.interstellar || layers.district[j] === DISTRICT.landmark) {
      return null
    }
    out.push(j)
  }
  return out
}

function drawLots(s: CloserScene, city: CloserCity, time: number): void {
  const { pix, plan, layers } = s
  const covered = new Uint8Array(plan.count)
  s.tops.length = 0
  s.broken = false
  const still = isStill(city)
  const radius = Math.max(8, layers.radius)
  for (let k = 0; k < layers.peak; k++) {
    const block = layers.status[k] === STATUS.empty || layers.district[k] === DISTRICT.landmark ? null : isAnchor(s, k)
    if (block !== null && plan.d[k] < radius * 0.75 && hash32(city.seed, k * 13) % 3 !== 0) {
      for (const j of block) {
        covered[j] = 1
      }
      covered[k] = 2
    }
  }
  for (let k = 0; k < layers.peak; k++) {
    const era = layers.era[k]
    if (layers.status[k] === STATUS.built && era >= ERA.industrial) {
      rect(pix, plan.x[k], plan.y[k], FOOT_W, FOOT_D, LOT_GROUND[era - ERA.industrial])
    }
  }
  for (let o = 0; o < plan.count; o++) {
    const k = plan.order[o]
    const status = layers.status[k]
    if (status === STATUS.empty || covered[k] === 1) {
      continue
    }
    const era = layers.era[k]
    const seed = lotSeed(city, k, plan)
    const closeness = Math.max(0, 1 - plan.d[k] / radius)
    if (layers.district[k] === DISTRICT.landmark) {
      const markEra = city.purpose === PURPOSE.holy ? Math.max(city.eraFounded, era) : era
      if (status === STATUS.built) {
        drawLandmark(pix, { purpose: city.purpose, era: markEra, family: city.family, gravity: city.gravity, x: plan.x[k], y: plan.y[k], seed, time, still })
        continue
      }
    }
    const spec = specOf(city.family, era, layers.district[k], city.purpose, seed, plan.x[k], plan.y[k], closeness, city.gravity)
    spec.time = time
    if (covered[k] === 2) {
      spec.x = plan.x[k]
      spec.y = plan.y[k] + 1
      spec.w = LOT_W + FOOT_W
      spec.d = LOT_H + FOOT_D - 1
      const mega = era >= ERA.mega
      spec.kind = city.gravity < 0.8 ? KIND.stepped : mega ? KIND.sprawl : city.family === FAMILY.frostholm ? KIND.dome : KIND.arcology
      spec.h = mega ? Math.round((8 + 4 * (seed & 3)) * city.gravity) : Math.round(spec.h * (city.gravity < 0.8 ? 1.1 : 1.35))
    }
    if (layers.rise[k] < 1) {
      spec.h = Math.max(1, Math.round(spec.h * layers.rise[k]))
    }
    if (status === STATUS.built && era >= ERA.interstellar && spec.h >= 14 && spec.w >= 6) {
      s.tops.push(spec.x, spec.y - spec.h, spec.h)
    }
    if (status === STATUS.built) {
      drawBuilding(pix, spec, city.family)
    } else {
      drawRuin(pix, spec, city, status, k, layers)
      s.broken = true
    }
  }
}

function drawOrbital(s: CloserScene, city: CloserCity, era: number): void {
  if (era < ERA.interstellar || city.cause !== CAUSE.none || (city.purpose !== PURPOSE.capital && city.purpose !== PURPOSE.spaceport)) {
    return
  }
  const k = s.layers.landmark
  const x = s.plan.x[k] + 3
  const top = s.plan.y[k] - 50
  line(s.pix, x, top, x, s.pix.y0 - 1, ROLE.tether)
  if (era >= ERA.mega) {
    rect(s.pix, x - 5, EDGE_ROWS + 1, 11, 2, ROLE.metalD)
    rect(s.pix, x - 3, EDGE_ROWS, 7, 1, ROLE.metal)
  }
}

function drawSurface(s: CloserScene, city: CloserCity, time: number): void {
  const { pix, ground, layers, plan } = s
  pix.data.set(s.base)
  const era = city.eraNow
  if (city.under !== null) {
    drawUnder(s, city)
  }
  drawFields(s, city, Math.max(city.cause !== CAUSE.none ? city.eraNow : era, ERA.villages))
  drawStreets(s, city, era)
  const palisade = era === ERA.villages && city.purpose === PURPOSE.capital
  const walled = palisade || ((era === ERA.kingdoms || era === ERA.earlyModern) && (layers.now >= 22 || city.purpose === PURPOSE.fortress || city.purpose === PURPOSE.capital))
  if (walled && city.cause === CAUSE.none) {
    drawWalls(pix, plan.cx, plan.cy, layers.radius + 2, era === ERA.earlyModern && city.purpose === PURPOSE.fortress, (x, y) => inside(pix, x, y) && ground.kind[pixAt(pix, x, y)] >= GROUND.land, palisade)
  }
  drawEdges(s, city, era, time)
  eraGround(s, city, era, time)
  drawLots(s, city, time)
  eraSky(s, city, era, time)
  drawOrbital(s, city, era)
  ruinOverlay(s, city)
  if (era === ERA.camps) {
    for (let k = 0; k < layers.now; k += 3) {
      dot(pix, plan.x[k] + 4, plan.y[k] + 3, (Math.floor(time * 5 + k) & 1) === 0 ? ROLE.fire : ROLE.fireD)
    }
  }
}

/* The foundations of the ruin a town was built over, showing between and beyond its new lots. */
function drawUnder(s: CloserScene, city: CloserCity): void {
  const under = city.under
  if (under === null) {
    return
  }
  const { pix, plan } = s
  const n = Math.min(plan.count, lotsFor(under.peak))
  for (let k = 0; k < n; k++) {
    const x = plan.x[k]
    const y = plan.y[k]
    if (hash32(city.seed, k * 31) % 4 === 0) {
      continue
    }
    rect(pix, x, y + 3, 5, 1, ROLE.stoneD)
    dot(pix, x, y + 2, ROLE.stoneD)
    dot(pix, x + 4, y + 1, ROLE.stone)
  }
}

/* The roles of the whole picture, row by row (s.frame gives its size). With `way` (the live view) the town's changes are drawn as they come; a sheet or a card shows it as it stands. */
export function drawCloser(s: CloserScene, city: CloserCity, time: number, way: LotWay | null = null): Uint8Array {
  layLots(city, s.plan, s.core, s.layers)
  const shown = way?.follow(city, s.layers, s.plan.d) ?? city
  if (city.family === FAMILY.deepglow) {
    drawDeep(s, shown, time)
    return s.pix.data
  }
  drawSurface(s, shown, time)
  return s.pix.data
}

/* RGBA of the drawn roles, by day (night 0) or by night (1); in between, a dithered mix of the two tables, a quarter of each row at a time so that every pass reads one table. */
export function resolveCloser(s: CloserScene, city: CloserCity, night: number, out: Uint8Array | Uint8ClampedArray): void {
  const t = styleTable(city.family, city.hue)
  const { data, w, h, x0, y0 } = s.pix
  const view = new Uint32Array(out.buffer, out.byteOffset, data.length)
  for (let j = 0; j < h; j++) {
    for (let k = 0; k < 4; k++) {
      resolveEvery4(data, j * w + k, (j + 1) * w, night > bayer(x0 + k, y0 + j) ? t.night : t.day, view)
    }
  }
}
