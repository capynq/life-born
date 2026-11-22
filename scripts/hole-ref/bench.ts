import { CloseGlobe } from '../../src/render/closeGlobe'
import { CloseHole } from '../../src/render/closeHole'
import { orbitTable } from '../../src/render/closeHoleOrbit'
import { CloudLayer } from '../../src/render/cloudLayer'
import { Framebuffer } from '../../src/render/framebuffer'
import { C } from '../../src/render/palette'
import { PortraitSurface } from '../../src/render/surfaceSlot'
import { planetSeed, representativeTempK, samplePlanet } from '../../src/surface'
import { testStars } from './gameShot'

/* bun scripts/hole-ref/bench.ts: table build per size and per-frame cost at the close-up framing (median of FRAMES),
   with a same-process CloseGlobe re-render as the yardstick. */

const W = 640
const H = 360
const FRAMES = 200
const WARM = 20

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

function p90(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length * 0.9)]
}

const t0 = performance.now()
orbitTable()
console.log(`photon orbit table (once per process): ${(performance.now() - t0).toFixed(1)} ms`)

for (const size of [6, 12, 24, 32]) {
  const hole = new CloseHole()
  const t1 = performance.now()
  hole.view({ cx: W / 2, cy: H / 2, shadowPx: size })
  const ms = performance.now() - t1
  const t = hole.tableFor(size)
  console.log(`size ${size} px: table + lens build ${ms.toFixed(1)} ms, table ${t.w} x ${t.h} cells`)
}

const hole = new CloseHole()
const frame = { w: W, h: H, cx: W / 2, cy: H / 2, size: 24 }
const stars = testStars(frame, 9)
const base = new Framebuffer(W, H)
base.clear(C.void)
const fb = new Framebuffer(W, H)
const haze = new CloudLayer()
haze.ensure(W, H)
const cases: [string, number, number, number][] = [
  ['quiet (lambda 0)', 0, 0, -Math.PI / 2],
  ['low (lambda 0.003)', 0.003, 0, -Math.PI / 2],
  ['high (lambda 0.5)', 0.5, 0, -Math.PI / 2],
  ['high + jet', 0.5, 1, -Math.PI / 2],
  ['high + jet, axis +0.65 rad', 0.5, 1, -Math.PI / 2 + 0.65],
  ['high + jet, axis +0.25 rad, sense -1', -0.5, 1, -Math.PI / 2 + 0.25],
]
for (const [name, lambda, jet, axis] of cases) {
  const times: number[] = []
  const starTimes: number[] = []
  for (let i = 0; i < FRAMES + WARM; i++) {
    fb.pixels.set(base.pixels)
    fb.emissive.fill(0)
    haze.clear()
    const look = { cx: W / 2, cy: H / 2, shadowPx: 24, lambda, jet, axis, time: i / 60, wind: jet }
    const ts = performance.now()
    hole.view(look)
    for (const s of stars) {
      hole.plotStar(fb, s.x, s.y, s.color)
    }
    const tm = performance.now()
    hole.draw(fb, haze, look)
    const te = performance.now()
    haze.finish()
    if (i >= WARM) {
      times.push(te - tm)
      starTimes.push(tm - ts)
    }
  }
  console.log(`${name}: draw median ${median(times).toFixed(3)} ms (p90 ${p90(times).toFixed(3)}), ${stars.length} bent stars ${median(starTimes).toFixed(3)} ms`)
}

const slot = new PortraitSurface()
const planet = samplePlanet('temperate', planetSeed(101, 3))
planet.period = 1000
slot.select(planet, 'temperate', 101, 3, representativeTempK('temperate'), 0.25)
const globe = new CloseGlobe()
for (const R of [48, 151]) {
  const times: number[] = []
  for (let i = 0; i < 80; i++) {
    const t = performance.now()
    globe.draw(fb, W / 2, H / 2, R, slot, { x: -1, y: 0 }, i * 3.7, { clouds: true })
    if (i >= 20) {
      times.push(performance.now() - t)
    }
  }
  console.log(`baseline CloseGlobe R=${R} re-render: median ${median(times).toFixed(3)} ms`)
}
