import { Framebuffer } from '../render/framebuffer'
import { drawGlobe } from '../render/globe'
import { drawSystem, drawSystemBack, drawSystemFront } from '../render/planets'
import { applyImpacts, axialTiltRad, cloudCover, clearClimateCache, clearSurfaceCache, dayLength, generateClimate, generateSurface, representativeTempK, samplePlanet, type Impact, type RingSpec } from '../surface'
import { generateSystem, starLight, type SystemSpec } from '../systems'

export interface BenchRow {
  name: string
  median: number
  p95: number
  iterations: number
}

export interface BenchOptions {
  quick?: boolean
}

const FULL_ITERATIONS = 60
const QUICK_ITERATIONS = 6
const WARMUP = 3
const SYSTEM_GAME_MASS = 12
const SYSTEM_PX_PER_WORLD = 70
const SYSTEM_SEED_LIMIT = 20000
const SYSTEM_PLANETS = 8
const DEMO_SEED = 808
const DEMO_GAME_TIME = 37
const DEMO_RING: RingSpec = { inner: 1.4, outer: 2.2, tilt: 0.35, gapInner: 1.7, gapOuter: 1.74, seed: 0x1234 }
const FB_SIZE = 256
const SYSTEM_FB_W = 640
const SYSTEM_FB_H = 480

function percentile(sorted: number[], q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}

export function timeIt(name: string, iterations: number, fn: (i: number) => void): BenchRow {
  for (let i = 0; i < WARMUP; i++) {
    fn(-1 - i)
  }
  const times: number[] = []
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now()
    fn(i)
    times.push(performance.now() - t0)
  }
  times.sort((a, b) => a - b)
  return { name, median: percentile(times, 0.5), p95: percentile(times, 0.95), iterations }
}

function findEightPlanetSystem(): SystemSpec {
  for (let seed = 1; seed < SYSTEM_SEED_LIMIT; seed++) {
    const spec = generateSystem(seed)
    if (spec.planets.length === SYSTEM_PLANETS) {
      return spec
    }
  }
  return generateSystem(1)
}

export function runRenderBench(options: BenchOptions = {}): BenchRow[] {
  const iterations = options.quick === true ? QUICK_ITERATIONS : FULL_ITERATIONS
  const rows: BenchRow[] = []

  const planet = samplePlanet('temperate', DEMO_SEED)
  const surface = { ...generateSurface(planet, 'temperate', DEMO_SEED), rings: DEMO_RING }
  const climate = generateClimate(surface, planet, representativeTempK('temperate'))
  const dl = dayLength(planet, DEMO_SEED)
  const fb = new Framebuffer(FB_SIZE, FB_SIZE)
  for (const r of [21, 48, 96]) {
    const opts = { rotation: 0.3, lightDir: { x: -1, y: -0.2 }, clouds: true, gameTime: DEMO_GAME_TIME, dayLength: dl, axialTilt: axialTiltRad(DEMO_SEED), season: 0.3, rings: true }
    rows.push(
      timeIt(`drawGlobe r=${r} (climate, clouds, rings)`, iterations, (i) => {
        opts.rotation = 0.3 + i * 0.07
        drawGlobe(fb, fb.emissive, FB_SIZE / 2, FB_SIZE / 2, r, surface, opts, climate)
      }),
    )
  }

  rows.push(
    timeIt('generateSurface (uncached, temperate)', iterations, (i) => {
      clearSurfaceCache()
      const seed = 1000 + Math.abs(i) * 97
      generateSurface(samplePlanet('temperate', seed), 'temperate', seed)
    }),
  )
  rows.push(
    timeIt('generateSurface (uncached, barren craters)', iterations, (i) => {
      clearSurfaceCache()
      const seed = 2000 + Math.abs(i) * 53
      generateSurface(samplePlanet('barren', seed), 'barren', seed)
    }),
  )
  rows.push(
    timeIt('generateClimate (uncached, 5 K buckets)', iterations, (i) => {
      clearClimateCache()
      generateClimate(surface, planet, 280 + (Math.abs(i) % 40) * 5)
    }),
  )
  rows.push(
    timeIt('cloudCover (grid recompute)', iterations, (i) => {
      cloudCover(surface, climate, DEMO_GAME_TIME + (i + 1) * (dl / 48), dl)
    }),
  )
  const impactBase = generateSurface(samplePlanet('frozen', DEMO_SEED), 'frozen', DEMO_SEED)
  rows.push(
    timeIt('applyImpacts (8 craters, uncached)', iterations, (i) => {
      const impacts: Impact[] = []
      for (let k = 0; k < 8; k++) {
        impacts.push({ lat: 0.2 * k - 0.6, lon: 0.5 * k + (i + 1) * 0.01, radiusCells: 3 + (k % 3), time: 0 })
      }
      applyImpacts(impactBase, impacts, 30 + i * 0.001, dl)
    }),
  )

  const spec = findEightPlanetSystem()
  const light = starLight(SYSTEM_GAME_MASS)
  const sysFb = new Framebuffer(SYSTEM_FB_W, SYSTEM_FB_H)
  const cx = SYSTEM_FB_W / 2
  const cy = SYSTEM_FB_H / 2
  rows.push(
    timeIt(`drawSystemBack (${spec.planets.length} planets, system zoom)`, iterations, () => {
      sysFb.clear(0)
      drawSystemBack(sysFb, cx, cy, SYSTEM_PX_PER_WORLD, spec, light, 1)
    }),
  )
  rows.push(
    timeIt(`drawSystemFront (${spec.planets.length} planets, system zoom)`, iterations, (i) => {
      drawSystemFront(sysFb, cx, cy, SYSTEM_PX_PER_WORLD, spec, light, i * 0.5, 1, { emissive: false, labels: null, visibility: null })
    }),
  )
  rows.push(
    timeIt(`drawSystem back+front (${spec.planets.length} planets, system zoom)`, iterations, (i) => {
      sysFb.clear(0)
      drawSystem(sysFb, cx, cy, SYSTEM_PX_PER_WORLD, spec, SYSTEM_GAME_MASS, i * 0.5)
    }),
  )
  return rows
}

export function formatBenchTable(rows: readonly BenchRow[]): string {
  const width = Math.max(...rows.map((r) => r.name.length), 4)
  const lines = [`${'benchmark'.padEnd(width)}  median ms   p95 ms   n`]
  for (const r of rows) {
    lines.push(`${r.name.padEnd(width)}  ${r.median.toFixed(3).padStart(9)}  ${r.p95.toFixed(3).padStart(8)}  ${String(r.iterations).padStart(3)}`)
  }
  return lines.join('\n')
}
