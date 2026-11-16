import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Starfield } from '../src/render/background'
import { Bloom } from '../src/render/bloom'
import { Camera } from '../src/render/camera'
import { composeRGBA } from '../src/render/compose'
import { DustLayer } from '../src/render/dust'
import { Effects } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { encodePNG } from '../src/render/png'
import { C, RAMP } from '../src/render/palette'
import { emitDisc, rampCircle } from '../src/render/raster'
import { Bodies, Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'

const WIDTH = 320
const HEIGHT = 180
const DUST_COUNT = 1500
const CLUMP_COUNT = 5
const CLUMP_SHARE = 0.6
const DISC_RADIUS = 140
const TIME = 0.8

const rng = new Rng(11)
const bodies = new Bodies(DUST_COUNT)
const clumps = Array.from({ length: CLUMP_COUNT }, () => ({
  x: rng.range(-110, 110),
  y: rng.range(-70, 70),
  spread: rng.range(12, 28),
}))
for (let i = 0; i < DUST_COUNT; i++) {
  let x: number
  let y: number
  if (rng.next() < CLUMP_SHARE) {
    const clump = clumps[rng.int(0, CLUMP_COUNT)]
    x = clump.x + rng.gaussian() * clump.spread
    y = clump.y + rng.gaussian() * clump.spread
  } else {
    const r = DISC_RADIUS * Math.sqrt(rng.next())
    const angle = rng.range(0, 2 * Math.PI)
    x = r * Math.cos(angle)
    y = r * Math.sin(angle)
  }
  bodies.add({ kind: Kind.Dust, x, y, mass: 0.001, radius: rng.range(0.4, 1.2) })
}

const cam = new Camera()
cam.zoom = 0.6
cam.setView(WIDTH, HEIGHT)

const fb = new Framebuffer(WIDTH, HEIGHT)
const starfield = new Starfield(7)
const dust = new DustLayer()
const effects = new Effects()
const bloom = new Bloom(4)

fb.clear(C.void)
starfield.draw(fb, cam, TIME)
dust.draw(fb, bodies, cam)

const stars = [
  { x: -70, y: -30, radius: 3, t: 0.3 },
  { x: 40, y: 20, radius: 4, t: 0.6 },
  { x: 95, y: -60, radius: 5, t: 0.9 },
]
for (const star of stars) {
  const sx = Math.round(cam.worldToScreenX(star.x))
  const sy = Math.round(cam.worldToScreenY(star.y))
  rampCircle(fb, sx, sy, star.radius, RAMP.star, star.t)
  emitDisc(fb, sx, sy, 14, C.starPale, 1.2)
}

effects.add({ kind: 'shockwave', x: 0, y: 0, born: 0, duration: 2, maxRadius: 120, color: C.haze })
effects.add({ kind: 'flash', x: 40, y: 20, born: 0.6, duration: 1, radius: 30, color: C.lavaBright })
effects.update(TIME)
effects.draw(fb, cam, TIME)

bloom.process(fb, 1)
const rgba = composeRGBA(fb, bloom, 3)
const png = encodePNG(fb.width * 3, fb.height * 3, rgba)

const outDir = join(import.meta.dir, '..', 'out')
mkdirSync(outDir, { recursive: true })
const outPath = join(outDir, 'sample.png')
writeFileSync(outPath, png)
console.log(outPath)
