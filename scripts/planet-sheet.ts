import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { Bloom } from '../src/render/bloom'
import { composeRGBA } from '../src/render/compose'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { encodePNG } from '../src/render/png'
import { C } from '../src/render/palette'
import { dayLength, generateSurface, planetSeed, samplePlanet, SAMPLE_CLASSES } from '../src/surface'

const outPath = process.argv[2] ?? 'out/planets.png'
const CELL = 96
const RADIUS = 40
const COLS = 6
const ROWS = 4
const STAR_SEEDS = [101, 202, 303]

const width = COLS * CELL
const height = ROWS * CELL
const fb = new Framebuffer(width, height)
fb.clear(C.void)
const emissive = fb.emissive
const legend: string[] = []

for (let row = 0; row < ROWS; row++) {
  for (let col = 0; col < COLS; col++) {
    const cls = SAMPLE_CLASSES[row * 2 + Math.floor(col / 3)]
    const starSeed = STAR_SEEDS[col % 3]
    const seed = planetSeed(starSeed, row * 2 + Math.floor(col / 3))
    const planet = samplePlanet(cls, seed)
    const surface = generateSurface(planet, cls, seed)
    const cx = col * CELL + CELL / 2
    const cy = row * CELL + CELL / 2
    const rotation = (seed / 4294967296) * 2 * Math.PI
    drawGlobe(fb, emissive, cx, cy, RADIUS, surface, { rotation, lightDir: { x: -1, y: -0.2 } })
    legend.push(`r${row} c${col}: ${cls} star=${starSeed} seed=${seed} day=${dayLength(planet, seed).toFixed(0)}s`)
  }
}

const bloom = new Bloom(4)
bloom.process(fb, 1)
const rgba = composeRGBA(fb, bloom, 1)
mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, encodePNG(width, height, rgba))
console.log(`wrote ${outPath} (${width}x${height})`)
console.log(legend.join('\n'))
