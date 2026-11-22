import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { Bloom } from '../src/render/bloom'
import { composeRGBA } from '../src/render/compose'
import { drawGlobe } from '../src/render/globe'
import { CloseGlobe, type CloseDrawOptions } from '../src/render/closeGlobe'
import { cityLightsLayer, craterLayers, ashLayers, lifeLayer, satelliteLayer } from '../src/bench/overlayDemo'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { Framebuffer } from '../src/render/framebuffer'
import { encodePNG } from '../src/render/png'
import { C } from '../src/render/palette'
import {
  applyImpacts,
  dayLength,
  generateClimate,
  generateSurface,
  type Impact,
  moonKind,
  moonSurface,
  planetSeed,
  representativeTempK,
  sampleClassOf,
  samplePlanet,
  SAMPLE_CLASSES,
  spawnedCyclones,
  TERRAIN,
} from '../src/surface'
import { bodyKey, SurfaceState, type LayerSpec } from '../src/surface/overlay'
import type { Climate, Surface } from '../src/surface/types'
import type { MoonSpec, PlanetClass, PlanetSpec } from '../src/systems/types'

if (process.argv.includes('--closeup')) {
  writeCloseupSheet()
  process.exit(0)
}

if (process.argv.includes('--overlays')) {
  writeOverlaySheet()
  process.exit(0)
}

const outPath = process.argv[2] ?? 'out/planets.png'
const climatePath = join(dirname(outPath), 'planets-climate.png')
const CELL = 96
const RADIUS = 40
const COLS = 6
const ROWS = 5
const STAR_SEEDS = [101, 202, 303]
const CLIMATE_TEMPS_K = [200, 240, 270, 290, 310, 340]
const CLIMATE_SEED = 4242
const WET_SEEDS = [11, 2024, 77777, 9001, 31337, 555]
const WET_TEMP_K = 288

interface Cell {
  cls: PlanetClass
  seed: number
  tempK: number
  starSeed: number
}

function writeSheet(path: string, cols: number, rows: number, cells: Cell[], legend: string[]): void {
  const width = cols * CELL
  const height = rows * CELL
  const fb = new Framebuffer(width, height)
  fb.clear(C.void)
  const emissive = fb.emissive
  cells.forEach((cell, index) => {
    const col = index % cols
    const row = Math.floor(index / cols)
    const planet = samplePlanet(cell.cls, cell.seed)
    const surface = generateSurface(planet, cell.cls, cell.seed)
    const climate = generateClimate(surface, planet, cell.tempK)
    const cx = col * CELL + CELL / 2
    const cy = row * CELL + CELL / 2
    const rotation = (cell.seed / 4294967296) * 2 * Math.PI
    drawGlobe(fb, emissive, cx, cy, RADIUS, surface, { rotation, lightDir: { x: -1, y: -0.2 } }, climate)
    legend.push(
      `r${row} c${col}: ${sampleClassOf(cell.cls, cell.seed)} tempK=${cell.tempK} star=${cell.starSeed} seed=${cell.seed} day=${dayLength(planet, cell.seed).toFixed(0)}s`,
    )
  })
  const bloom = new Bloom(4)
  bloom.process(fb, 1)
  const rgba = composeRGBA(fb, bloom, 1)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, encodePNG(width, height, rgba))
  console.log(`wrote ${path} (${width}x${height})`)
}

const mainCells: Cell[] = []
const mainLegend: string[] = []
for (let row = 0; row < ROWS; row++) {
  for (let col = 0; col < COLS; col++) {
    const cls = SAMPLE_CLASSES[row * 2 + Math.floor(col / 3)]
    const starSeed = STAR_SEEDS[col % 3]
    const seed = planetSeed(starSeed, row * 2 + Math.floor(col / 3))
    mainCells.push({ cls, seed, tempK: representativeTempK(cls), starSeed })
  }
}
writeSheet(outPath, COLS, ROWS, mainCells, mainLegend)
console.log(mainLegend.join('\n'))

const climateCells: Cell[] = []
for (const tempK of CLIMATE_TEMPS_K) {
  climateCells.push({ cls: 'temperate', seed: CLIMATE_SEED, tempK, starSeed: 0 })
}
for (const seed of WET_SEEDS) {
  climateCells.push({ cls: 'temperate', seed, tempK: WET_TEMP_K, starSeed: 0 })
}
const climateLegend: string[] = []
writeSheet(climatePath, CLIMATE_TEMPS_K.length, 2, climateCells, climateLegend)
console.log(climateLegend.join('\n'))

interface WeatherCell {
  cls: PlanetClass
  seed: number
  tempK: number
  season: number
  tilt: number
  clouds: boolean
  gameTime: number
  impacts: Impact[]
}

const WEATHER_DAY = 60
const WEATHER_TILT = (30 * Math.PI) / 180

function findOcean(surface: Surface): number {
  const equatorRows = [surface.rows / 2 - 1, surface.rows / 2, surface.rows / 2 + 1]
  for (let i = 0; i < surface.cols * surface.rows; i++) {
    const row = Math.floor(i / surface.cols)
    if (surface.terrain[i] === TERRAIN.deepWater && equatorRows.includes(row)) {
      return i
    }
  }
  return 0
}

function cellLat(index: number, surface: Surface): number {
  return Math.PI / 2 - ((Math.floor(index / surface.cols) + 0.5) * Math.PI) / surface.rows
}

function cellLon(index: number, surface: Surface): number {
  return -Math.PI + ((index % surface.cols) + 0.5) * ((2 * Math.PI) / surface.cols)
}

function findCycloneTime(seed: number): number {
  const planet = samplePlanet('temperate', seed)
  const surface = generateSurface(planet, 'temperate', seed)
  const climate = generateClimate(surface, planet, 288, 0.25, WEATHER_TILT)
  let best = 0
  let bestStrength = 0
  for (let t = 0; t < 4 * WEATHER_DAY; t += 3) {
    for (const cyclone of spawnedCyclones(surface, climate, t, WEATHER_DAY)) {
      if (cyclone.strength > bestStrength) {
        bestStrength = cyclone.strength
        best = t
      }
    }
  }
  return best
}

function drawWeatherCell(fb: Framebuffer, cell: WeatherCell, col: number, row: number): void {
  const planet: PlanetSpec = samplePlanet(cell.cls, cell.seed)
  const base = generateSurface(planet, cell.cls, cell.seed)
  const surface = cell.impacts.length > 0 ? applyImpacts(base, cell.impacts, cell.gameTime, WEATHER_DAY) : base
  const climate: Climate = generateClimate(base, planet, cell.tempK, cell.season, cell.tilt)
  const cx = col * CELL + CELL / 2
  const cy = row * CELL + CELL / 2
  const rotation = (cell.seed / 4294967296) * 2 * Math.PI
  drawGlobe(
    fb,
    fb.emissive,
    cx,
    cy,
    RADIUS,
    surface,
    {
      rotation,
      lightDir: { x: -1, y: -0.2 },
      axialTilt: cell.tilt,
      season: cell.season,
      clouds: cell.clouds,
      gameTime: cell.gameTime,
      dayLength: WEATHER_DAY,
    },
    climate,
  )
}

const weatherPath = join(dirname(outPath), 'planets-weather.png')
const weatherCells: WeatherCell[] = []
for (const season of [0, 0.25, 0.5, 0.75]) {
  weatherCells.push({ cls: 'temperate', seed: CLIMATE_SEED, tempK: 288, season, tilt: WEATHER_TILT, clouds: true, gameTime: 0, impacts: [] })
}
weatherCells.push({ cls: 'temperate', seed: CLIMATE_SEED, tempK: 288, season: 0.25, tilt: WEATHER_TILT, clouds: false, gameTime: 0, impacts: [] })
const cycloneSeed = 11
weatherCells.push({
  cls: 'temperate',
  seed: cycloneSeed,
  tempK: 288,
  season: 0.25,
  tilt: WEATHER_TILT,
  clouds: true,
  gameTime: findCycloneTime(cycloneSeed),
  impacts: [],
})
const frozenSeed = 808
const frozenImpacts: Impact[] = [
  { lat: 0.5, lon: 0.3, radiusCells: 7, time: 2 * WEATHER_DAY - 0.1 * WEATHER_DAY },
  { lat: -0.2, lon: 2.4, radiusCells: 5, time: 2 * WEATHER_DAY - 1.0 * WEATHER_DAY },
  { lat: 0.9, lon: -1.5, radiusCells: 4, time: 2 * WEATHER_DAY - 4 * WEATHER_DAY },
]
const oceanBase = generateSurface(samplePlanet('temperate', cycloneSeed), 'temperate', cycloneSeed)
const oceanIdx = findOcean(oceanBase)
const desertImpacts: Impact[] = [
  { lat: 0.3, lon: -0.8, radiusCells: 6, time: 2 * WEATHER_DAY - 0.2 * WEATHER_DAY },
  { lat: -0.6, lon: 1.7, radiusCells: 4, time: 2 * WEATHER_DAY - 2.5 * WEATHER_DAY },
]
weatherCells.push({ cls: 'frozen', seed: frozenSeed, tempK: 190, season: 0.25, tilt: WEATHER_TILT, clouds: false, gameTime: 2 * WEATHER_DAY, impacts: frozenImpacts })
weatherCells.push({ cls: 'desert', seed: 11, tempK: 330, season: 0.25, tilt: WEATHER_TILT, clouds: true, gameTime: 2 * WEATHER_DAY, impacts: desertImpacts })
weatherCells.push({
  cls: 'temperate',
  seed: cycloneSeed,
  tempK: 288,
  season: 0.25,
  tilt: WEATHER_TILT,
  clouds: false,
  gameTime: 2 * WEATHER_DAY,
  impacts: [{ lat: cellLat(oceanIdx, oceanBase), lon: cellLon(oceanIdx, oceanBase), radiusCells: 5, time: 2 * WEATHER_DAY - 0.1 * WEATHER_DAY }],
})
weatherCells.push({ cls: 'frozen', seed: frozenSeed, tempK: 190, season: 0.25, tilt: WEATHER_TILT, clouds: false, gameTime: 2 * WEATHER_DAY, impacts: frozenImpacts.slice(0, 1) })
weatherCells.push({ cls: 'frozen', seed: 1234, tempK: 190, season: 0.25, tilt: WEATHER_TILT, clouds: false, gameTime: 0, impacts: [] })

const weatherFb = new Framebuffer(CLIMATE_TEMPS_K.length * CELL, 2 * CELL)
weatherFb.clear(C.void)
weatherCells.forEach((cell, index) => {
  drawWeatherCell(weatherFb, cell, index % 6, Math.floor(index / 6))
})
const weatherBloom = new Bloom(4)
weatherBloom.process(weatherFb, 1)
mkdirSync(dirname(weatherPath), { recursive: true })
writeFileSync(weatherPath, encodePNG(weatherFb.width, weatherFb.height, composeRGBA(weatherFb, weatherBloom, 1)))
console.log(`wrote ${weatherPath} (${weatherFb.width}x${weatherFb.height})`)

interface GiantSlot {
  surface: Surface
  climate: Climate | undefined
  gameTime: number
  dayLen: number
}

function findSeed(limit: number, accept: (seed: number) => boolean): number {
  for (let seed = 1; seed < limit; seed++) {
    if (accept(seed)) {
      return seed
    }
  }
  return 1
}

function hasStorm(surface: Surface): boolean {
  return surface.terrain.includes(TERRAIN.gasStorm) || surface.terrain.includes(TERRAIN.iceStorm)
}

const GIANT_SEEDS = 500
const GIANT_RADIUS = 24
const gasSeeds: number[] = []
for (let seed = 1; seed < GIANT_SEEDS && gasSeeds.length < 4; seed++) {
  const planet = samplePlanet('gas-giant', seed)
  const surface = generateSurface(planet, 'gas-giant', seed)
  if (surface.rings != null && hasStorm(surface)) {
    gasSeeds.push(seed)
  }
}
const iceSeeds: number[] = []
for (let seed = 1; seed < GIANT_SEEDS && iceSeeds.length < 2; seed++) {
  const planet = samplePlanet('ice-giant', seed)
  if (generateSurface(planet, 'ice-giant', seed).rings != null) {
    iceSeeds.push(seed)
  }
}
const moonSpec: MoonSpec = { name: 'moon', xm: 0.05, e: 0, omega: 0, m0: 0, period: 1, radiusEarth: 0.3 }
const volcanicMoonSeed = findSeed(GIANT_SEEDS, (seed) => moonKind(moonSpec, 'gas-giant', seed) === 'volcanic')
const icyMoonSeed = findSeed(GIANT_SEEDS, (seed) => moonKind(moonSpec, 'gas-giant', seed) === 'icy')

function giantSlot(cls: PlanetClass, seed: number): GiantSlot {
  const planet = samplePlanet(cls, seed)
  const surface = generateSurface(planet, cls, seed)
  return {
    surface,
    climate: generateClimate(surface, planet, representativeTempK(cls)),
    gameTime: 0.3 * dayLength(planet, seed),
    dayLen: dayLength(planet, seed),
  }
}

const giantSlots: GiantSlot[] = [
  ...gasSeeds.map((seed) => giantSlot('gas-giant', seed)),
  ...iceSeeds.slice(0, 1).map((seed) => giantSlot('ice-giant', seed)),
  ...iceSeeds.slice(1).map((seed) => giantSlot('ice-giant', seed)),
]
const moonSlots: GiantSlot[] = [volcanicMoonSeed, icyMoonSeed].map((seed) => {
  const surface = moonSurface(moonSpec, 'gas-giant', seed)
  return { surface, climate: undefined, gameTime: 0, dayLen: WEATHER_DAY }
})
const barrenSeed = 2000
const greenhouseSeed = 3000
const extraSlots: GiantSlot[] = [
  giantSlot('barren', barrenSeed),
  giantSlot('greenhouse', greenhouseSeed),
]
const giantCells = [...giantSlots.slice(0, 5), ...giantSlots.slice(5), ...moonSlots, ...extraSlots]

const giantsFb = new Framebuffer(5 * CELL, 2 * CELL)
giantsFb.clear(C.void)
giantCells.forEach((slot, index) => {
  const col = index % 5
  const row = Math.floor(index / 5)
  drawGlobe(
    giantsFb,
    giantsFb.emissive,
    col * CELL + CELL / 2,
    row * CELL + CELL / 2,
    GIANT_RADIUS,
    slot.surface,
    { rotation: 0.4 * index, lightDir: { x: -1, y: -0.2 }, gameTime: slot.gameTime, dayLength: slot.dayLen, rings: true },
    slot.climate,
  )
})
const giantsBloom = new Bloom(4)
giantsBloom.process(giantsFb, 1)
const giantsPath = join(dirname(outPath), 'planets-giants.png')
writeFileSync(giantsPath, encodePNG(giantsFb.width, giantsFb.height, composeRGBA(giantsFb, giantsBloom, 1)))
console.log(`wrote ${giantsPath} (${giantsFb.width}x${giantsFb.height})`)

function writeCloseupSheet(): void {
  const closeupStars = [101, 202, 303]
  const cellSmall = 240
  const cellBig = 480
  const radiusSmall = 100
  const radiusBig = 200
  const sheetCols = 5
  const season = 0.25
  const light = { x: -1, y: -0.2 }
  const path = join(process.env.CLAUDE_JOB_DIR ?? 'out', 'tmp', 'c2', 'closeup-sheet.png')
  const width = sheetCols * cellSmall
  const height = 2 * cellSmall + cellBig
  const fb = new Framebuffer(width, height)
  fb.clear(C.void)
  const slot = new PortraitSurface()
  const renderer = new CloseGlobe()
  const place = (cls: PlanetClass, starSeed: number, index: number, R: number, x0: number, y0: number, cell: number): void => {
    const seed = planetSeed(starSeed, index)
    slot.select(samplePlanet(cls, seed), cls, starSeed, index, representativeTempK(cls), season)
    renderer.settle(slot, R)
    renderer.draw(fb, x0 + cell / 2, y0 + cell / 2, R, slot, light, 0.3 * slot.day)
  }
  SAMPLE_CLASSES.forEach((cls, i) => {
    const col = i % sheetCols
    const row = Math.floor(i / sheetCols)
    place(cls, closeupStars[i % 3], i, radiusSmall, col * cellSmall, row * cellSmall, cellSmall)
  })
  place('temperate', closeupStars[0], 1, radiusBig, 0, 2 * cellSmall, cellBig)
  let ringed = -1
  for (let index = 0; index < 500 && ringed < 0; index++) {
    const seed = planetSeed(closeupStars[0], index)
    if (generateSurface(samplePlanet('gas-giant', seed), 'gas-giant', seed).rings != null) {
      ringed = index
    }
  }
  place('gas-giant', closeupStars[0], ringed, radiusSmall, cellBig, 2 * cellSmall, cellBig)
  const bloom = new Bloom(4)
  bloom.process(fb, 1)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, encodePNG(width, height, composeRGBA(fb, bloom, 1)))
  console.log(`wrote ${path} (${width}x${height}) ringed index ${ringed}`)
}

function writeOverlaySheet(): void {
  const star = 101
  const index = 3
  const cls = 'temperate'
  const size = 260
  const R = 100
  const cols = 3
  const path = join(process.env.CLAUDE_JOB_DIR ?? 'out', 'tmp', 'c4', 'overlay-sheet.png')
  const width = cols * size
  const height = 2 * size
  const fb = new Framebuffer(width, height)
  fb.clear(C.void)
  const slot = new PortraitSurface()
  slot.select(samplePlanet(cls, planetSeed(star, index)), cls, star, index, representativeTempK(cls), 0.25)
  const surface = slot.current as Surface
  const light = { x: -1, y: -0.2 }
  const state = new SurfaceState()
  const globe = new CloseGlobe()
  const place = (col: number, row: number, key: string, options: CloseDrawOptions): void => {
    const x0 = col * size
    const y0 = row * size
    const full: CloseDrawOptions = { ...options, overlay: state.overlay(key) }
    globe.settle(slot, R, full)
    globe.draw(fb, x0 + size / 2, y0 + size / 2, R, slot, light, 0.3 * slot.day, full)
  }
  const addAll = (key: string, specs: LayerSpec[]): void => {
    for (const spec of specs) {
      state.add(key, spec)
    }
  }

  const lifeKey = bodyKey(1, index)
  addAll(lifeKey, [lifeLayer(surface, 0.2)])
  const lifeLevels = [0.2, 0.6, 1]
  lifeLevels.forEach((level, col) => {
    if (col > 0) {
      state.update(lifeKey, 'life', lifeLayer(surface, level))
    }
    place(col, 0, lifeKey, {})
  })

  const nightKey = bodyKey(1, index, 0)
  addAll(nightKey, [cityLightsLayer(surface), satelliteLayer()])
  place(0, 1, nightKey, {})

  const craterKey = bodyKey(1, index, 1)
  addAll(craterKey, craterLayers(surface))
  place(1, 1, craterKey, {})

  const ashKey = bodyKey(1, index, 2)
  addAll(ashKey, ashLayers(surface))
  place(2, 1, ashKey, {})

  const bloom = new Bloom(4)
  bloom.process(fb, 1)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, encodePNG(width, height, composeRGBA(fb, bloom, 1)))
  console.log(`wrote ${path} (${width}x${height})`)
}
