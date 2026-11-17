import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { Bloom } from '../src/render/bloom'
import { composeRGBA } from '../src/render/compose'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { encodePNG } from '../src/render/png'
import { C } from '../src/render/palette'
import {
  dayLength,
  generateClimate,
  generateSurface,
  planetSeed,
  representativeTempK,
  samplePlanet,
  SAMPLE_CLASSES,
} from '../src/surface'
import type { PlanetClass } from '../src/systems/types'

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
