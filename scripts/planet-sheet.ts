import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { Bloom } from '../src/render/bloom'
import { composeRGBA } from '../src/render/compose'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { encodePNG } from '../src/render/png'
import { C } from '../src/render/palette'
import {
  applyImpacts,
  dayLength,
  generateClimate,
  generateSurface,
  type Impact,
  planetSeed,
  representativeTempK,
  samplePlanet,
  SAMPLE_CLASSES,
  spawnedCyclones,
  TERRAIN,
} from '../src/surface'
import type { Climate, Surface } from '../src/surface/types'
import type { PlanetClass, PlanetSpec } from '../src/systems/types'

const outPath = process.argv[2] ?? 'out/planets.png'
const climatePath = join(dirname(outPath), 'planets-climate.png')
const CELL = 96
const RADIUS = 40
const COLS = 6
const ROWS = 4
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
      `r${row} c${col}: ${cell.cls} tempK=${cell.tempK} star=${cell.starSeed} seed=${cell.seed} day=${dayLength(planet, cell.seed).toFixed(0)}s`,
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
