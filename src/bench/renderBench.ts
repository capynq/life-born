import { CloseGlobe } from '../render/closeGlobe'
import { GlobeDetail } from '../render/globeDetail'
import { Framebuffer } from '../render/framebuffer'
import { Camera } from '../render/camera'
import { DarkMatterLayer } from '../render/dust'
import { PortraitSurface } from '../render/surfaceSlot'
import { drawGlobe } from '../render/globe'
import { drawSystem, drawSystemBack, drawSystemFront } from '../render/planets'
import { applyImpacts, axialTiltRad, cloudCover, clearClimateCache, clearSurfaceCache, dayLength, generateClimate, generateSurface, planetSeed, representativeTempK, samplePlanet, type Climate, type Impact, type RingSpec, type Surface } from '../surface'
import { generateSystem, starLight, type SystemSpec } from '../systems'
import { bodyKey, SurfaceState, type PaintLayer } from '../surface/overlay'
import { benchLayers } from './overlayDemo'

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

export const GLOW_WIDTH = 480
export const GLOW_HEIGHT = 360
export const GLOW_ZOOM = 0.35
export const GLOW_HALOS = 8
export const GLOW_RT = 114

export function benchHaloGlow(iterations: number): BenchRow {
  const fb = new Framebuffer(GLOW_WIDTH, GLOW_HEIGHT)
  const cam = new Camera()
  cam.setView(GLOW_WIDTH, GLOW_HEIGHT)
  cam.zoomTo(GLOW_ZOOM)
  const halos = new Float32Array(GLOW_HALOS * 8)
  for (let h = 0; h < GLOW_HALOS; h++) {
    const angle = (h / GLOW_HALOS) * Math.PI * 2
    const dist = 60 + (h % 3) * 40
    halos.set([h + 1, 0, Math.cos(angle) * dist, Math.sin(angle) * dist * 0.7, 6000, GLOW_RT, 800, -1], h * 8)
  }
  const empty = { count: 0, kind: new Uint8Array(0), x: new Float64Array(0), y: new Float64Array(0), radius: new Float32Array(0) }
  const layer = new DarkMatterLayer()
  return timeIt(`dark-matter halo glow, ${GLOW_HALOS} halos (${GLOW_WIDTH}x${GLOW_HEIGHT}, zoom ${GLOW_ZOOM}, r_t ${GLOW_RT})`, iterations, () => {
    layer.draw(fb, empty, cam, halos)
  })
}

export function runRenderBench(options: BenchOptions = {}): BenchRow[] {
  const iterations = options.quick === true ? QUICK_ITERATIONS : FULL_ITERATIONS
  const rows: BenchRow[] = [benchHaloGlow(iterations)]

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
      drawSystemBack(sysFb, cx, cy, SYSTEM_PX_PER_WORLD, spec, light, 1, 0, 1)
    }),
  )
  rows.push(
    timeIt(`drawSystemFront (${spec.planets.length} planets, system zoom)`, iterations, (i) => {
      drawSystemFront(sysFb, cx, cy, SYSTEM_PX_PER_WORLD, spec, light, i * 0.5, 1, { emissive: false, names: null, discs: null, visibility: null })
    }),
  )
  rows.push(
    timeIt(`drawSystem back+front (${spec.planets.length} planets, system zoom)`, iterations, (i) => {
      sysFb.clear(0)
      drawSystem(sysFb, cx, cy, SYSTEM_PX_PER_WORLD, spec, SYSTEM_GAME_MASS, i * 0.5)
    }),
  )
  addCloseGlobeRows(rows, iterations)
  addOverlayRows(rows, iterations)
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

const WARM_DRAWS = 60
const CLOSE_STARS = 101
const CLOSE_RADII = [100, 150, 200]
const CLOSE_TEMPERATE_INDEX = 3
const TAU = 2 * Math.PI
const CLOSE_LIGHT = { x: -1, y: -0.2 }
const BAKE_LEVEL = 1024
const BAKE_SLICE_LEVELS = 8

function closeSlot(cls: 'temperate' | 'gas-giant', index: number): PortraitSurface {
  const seed = planetSeed(CLOSE_STARS, index)
  const slot = new PortraitSurface()
  slot.select(samplePlanet(cls, seed), cls, CLOSE_STARS, index, representativeTempK(cls), 0.25)
  return slot
}

function ringedGiantIndex(): number {
  for (let index = 0; index < 500; index++) {
    const seed = planetSeed(CLOSE_STARS, index)
    if (generateSurface(samplePlanet('gas-giant', seed), 'gas-giant', seed).rings != null) {
      return index
    }
  }
  return 0
}

function addCloseGlobeRows(rows: BenchRow[], iterations: number): void {
  const temperate = closeSlot('temperate', CLOSE_TEMPERATE_INDEX)
  for (const R of CLOSE_RADII) {
    const globe = new CloseGlobe()
    globe.settle(temperate, R)
    const size = Math.ceil(R * 2.5)
    const fb = new Framebuffer(size, size)
    const step = ((1.2 / R) * temperate.day) / TAU
    warmDraws(globe, fb, R, temperate, step, size)
    rows.push(
      timeIt(`closeGlobe R=${R} (full re-render, rotation advancing)`, iterations, (i) => {
        globe.draw(fb, size / 2, size / 2, R, temperate, CLOSE_LIGHT, step * (i + 1))
      }),
    )
  }
  const ringed = closeSlot('gas-giant', ringedGiantIndex())
  const ringR = 200
  const ringGlobe = new CloseGlobe()
  ringGlobe.settle(ringed, ringR)
  const ringSize = Math.ceil(ringR * 2.5)
  const ringFb = new Framebuffer(ringSize, ringSize)
  const ringStep = ((1.2 / ringR) * ringed.day) / TAU
  warmDraws(ringGlobe, ringFb, ringR, ringed, ringStep, ringSize)
  rows.push(
    timeIt(`closeGlobe R=${ringR} ringed (full re-render, rings + shadow)`, iterations, (i) => {
      ringGlobe.draw(ringFb, ringSize / 2, ringSize / 2, ringR, ringed, CLOSE_LIGHT, ringStep * (i + 1))
    }),
  )
  const blitGlobe = new CloseGlobe()
  blitGlobe.settle(temperate, 200)
  const blitFb = new Framebuffer(Math.ceil(200 * 2.5), Math.ceil(200 * 2.5))
  blitGlobe.draw(blitFb, blitFb.width / 2, blitFb.height / 2, 200, temperate, CLOSE_LIGHT, 0)
  rows.push(
    timeIt('closeGlobe R=200 blit only (sprite cached)', iterations, () => {
      blitGlobe.draw(blitFb, blitFb.width / 2, blitFb.height / 2, 200, temperate, CLOSE_LIGHT, 0)
    }),
  )

  const bakeSurface = closeSlot('temperate', CLOSE_TEMPERATE_INDEX).current
  const bakeClimate = closeSlot('temperate', CLOSE_TEMPERATE_INDEX).climateMap ?? undefined
  if (bakeSurface === null) {
    return
  }
  rows.push(
    timeIt('detail bake, first slice (warp field + 256 level)', iterations, () => {
      const detail = new GlobeDetail(bakeSurface, bakeClimate)
      detail.request(256)
      detail.step()
    }),
  )
  const sliceTimes: number[] = []
  let detail = freshBake(bakeSurface, bakeClimate)
  for (let i = 0; i < iterations * BAKE_SLICE_LEVELS; i++) {
    if (!detail.pending) {
      detail = freshBake(bakeSurface, bakeClimate)
    }
    const t0 = performance.now()
    detail.step()
    sliceTimes.push(performance.now() - t0)
  }
  sliceTimes.sort((a, b) => a - b)
  rows.push({
    name: `detail bake slice, 1024x512 (64 rows)`,
    median: percentile(sliceTimes, 0.5),
    p95: percentile(sliceTimes, 0.95),
    iterations: sliceTimes.length,
  })
  rows.push(
    timeIt('detail bake, full 1024x512 (all levels from canonical)', iterations, () => {
      const full = new GlobeDetail(bakeSurface, bakeClimate)
      full.request(BAKE_LEVEL)
      full.bakeAll()
    }),
  )
}

function addOverlayRows(rows: BenchRow[], iterations: number): void {
  const temperate = closeSlot('temperate', CLOSE_TEMPERATE_INDEX)
  const surface = temperate.current
  const climate = temperate.climateMap ?? undefined
  if (surface === null) {
    return
  }
  const state = new SurfaceState()
  const key = bodyKey(1, CLOSE_TEMPERATE_INDEX)
  for (const spec of benchLayers(surface)) {
    state.add(key, spec)
  }
  const overlay = state.overlay(key)
  const paint = overlay.layers.filter((layer): layer is PaintLayer => layer.kind === 'paint')
  for (const R of [150, 200]) {
    const globe = new CloseGlobe()
    globe.settle(temperate, R, { overlay })
    const size = Math.ceil(R * 2.5)
    const fb = new Framebuffer(size, size)
    const step = ((1.2 / R) * temperate.day) / TAU
    for (let i = 0; i < WARM_DRAWS; i++) {
      globe.draw(fb, size / 2, size / 2, R, temperate, CLOSE_LIGHT, step * (-i - 1), { overlay })
    }
    rows.push(
      timeIt(`closeGlobe R=${R} + 3 layers (full re-render, rotation advancing)`, iterations, (i) => {
        globe.draw(fb, size / 2, size / 2, R, temperate, CLOSE_LIGHT, step * (i + 1), { overlay })
      }),
    )
  }
  const cached = new CloseGlobe()
  cached.settle(temperate, 200, { overlay })
  const cachedSize = Math.ceil(200 * 2.5)
  const cachedFb = new Framebuffer(cachedSize, cachedSize)
  cached.draw(cachedFb, cachedSize / 2, cachedSize / 2, 200, temperate, CLOSE_LIGHT, 0, { overlay })
  rows.push(
    timeIt('closeGlobe R=200 + 3 layers blit only (sprite cached, orbit drawn)', iterations, (i) => {
      cached.draw(cachedFb, cachedSize / 2, cachedSize / 2, 200, temperate, CLOSE_LIGHT, i * 0.001, { overlay })
    }),
  )
  const paintSlices: number[] = []
  const repaint = (): GlobeDetail => {
    const detail = freshBake(surface, climate)
    detail.setPaint(paint, 1)
    return detail
  }
  let detail = repaint()
  for (let i = 0; i < iterations * BAKE_SLICE_LEVELS; i++) {
    if (!detail.pending) {
      detail = repaint()
    }
    const t0 = performance.now()
    detail.step()
    paintSlices.push(performance.now() - t0)
  }
  paintSlices.sort((a, b) => a - b)
  rows.push({
    name: 'detail re-bake slice with paint, 1024x512 (64 rows)',
    median: percentile(paintSlices, 0.5),
    p95: percentile(paintSlices, 0.95),
    iterations: paintSlices.length,
  })
}

function freshBake(surface: Surface, climate: Climate | undefined): GlobeDetail {
  const detail = new GlobeDetail(surface, climate)
  detail.request(512)
  detail.bakeAll()
  detail.request(BAKE_LEVEL)
  return detail
}

function warmDraws(globe: CloseGlobe, fb: Framebuffer, R: number, slot: PortraitSurface, step: number, size: number): void {
  for (let i = 0; i < WARM_DRAWS; i++) {
    globe.draw(fb, size / 2, size / 2, R, slot, CLOSE_LIGHT, step * (-i - 1))
  }
}
