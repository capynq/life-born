import { Bloom } from '../render/bloom'
import { drawGlobe } from '../render/globe'
import { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { Presenter } from '../render/present'
import { axialTiltRad, dayLength, generateClimate, generateSurface, samplePlanet, representativeTempK } from '../surface'
import { formatBenchTable, runRenderBench } from './renderBench'

const DEMO_SEED = 808
const DEMO_RADIUS = 96
const FRAMES_MEASURED = 240
const DEMO_RING = { inner: 1.4, outer: 2.2, tilt: 0.35, gapInner: 1.7, gapOuter: 1.74, seed: 0x1234 }

function percentile(sorted: number[], q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}

export function mountRenderBench(): void {
  const table = document.getElementById('table')
  const readout = document.getElementById('frames')
  const canvas = document.getElementById('view')
  if (!(table instanceof HTMLElement) || !(readout instanceof HTMLElement) || !(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Life-Born: render bench page is missing its table, readout or canvas')
  }
  table.textContent = 'running…'
  requestAnimationFrame(() => {
    const rows = runRenderBench()
    table.textContent = formatBenchTable(rows)
    startFrameReadout(canvas, readout)
  })
}

function startFrameReadout(canvas: HTMLCanvasElement, readout: HTMLElement): void {
  const presenter = new Presenter(canvas)
  const bloom = new Bloom(4)
  const size = presenter.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio)
  const fb = new Framebuffer(size.artW, size.artH)
  const planet = samplePlanet('temperate', DEMO_SEED)
  const base = generateSurface(planet, 'temperate', DEMO_SEED)
  const surface = { ...base, rings: DEMO_RING }
  const climate = generateClimate(surface, planet, representativeTempK('temperate'))
  const day = dayLength(planet, DEMO_SEED)
  const tilt = axialTiltRad(DEMO_SEED)
  const times: number[] = []
  let last = performance.now()
  let frame = 0
  const step = (now: number): void => {
    const dt = now - last
    last = now
    if (frame > 0) {
      times.push(dt)
    }
    frame++
    fb.clear(C.void)
    const t = now / 1000
    drawGlobe(
      fb,
      fb.emissive,
      fb.width / 2,
      fb.height / 2,
      Math.min(DEMO_RADIUS, Math.floor(Math.min(fb.width, fb.height) / 2) - 12),
      surface,
      { rotation: (t * 2 * Math.PI) / day, lightDir: { x: -1, y: -0.2 }, clouds: true, gameTime: t * 8, dayLength: day, axialTilt: tilt, season: (t / 30) % 1, rings: true },
      climate,
    )
    bloom.process(fb, 1)
    presenter.present(fb, bloom)
    if (times.length < FRAMES_MEASURED) {
      readout.textContent = `frames ${times.length}/${FRAMES_MEASURED} (demo globe with clouds, rings, season)`
      requestAnimationFrame(step)
      return
    }
    const sorted = [...times].sort((a, b) => a - b)
    const median = percentile(sorted, 0.5)
    readout.textContent = `frame time (rAF, demo globe) median ${median.toFixed(2)} ms · p95 ${percentile(sorted, 0.95).toFixed(2)} ms · ${(1000 / median).toFixed(0)} fps`
  }
  requestAnimationFrame(step)
}
