import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { CloudLayer } from '../src/render/cloudLayer'
import { Framebuffer } from '../src/render/framebuffer'
import { GalaxyForms, type FormMembers } from '../src/render/galaxyFormDraw'
import { C } from '../src/render/palette'
import type { Galaxy } from '../src/galaxies/tracker'
import type { Morphology } from '../src/galaxies/morphology'

const WIDTH = 427
const HEIGHT = 267
const GALAXIES = 40
const FRAMES = 60
const MEDIAN_LIMIT_MS = 1.5
const MORPHS: readonly Morphology[] = ['SPIRAL', 'BARRED SPIRAL', 'ELLIPTICAL', 'IRREGULAR', 'DISC']

function galaxyOf(k: number): Galaxy {
  const col = k % 8
  const row = Math.floor(k / 8)
  return {
    uid: k + 1, key: k, name: `G${k}`, tag: 'T', anchorId: k + 1, count: 30 + (k % 5) * 20, members: new Set<number>(),
    cx: (col - 3.5) * 650, cy: (row - 2) * 650, vx: 0, vy: 0, stellarMass: 800 + k * 40, stars: 30, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0,
    radius: 60 + (k % 7) * 25, morph: MORPHS[k % MORPHS.length], vOverSigma: 1, axisRatio: 0.7, size: 'STANDARD', established: true,
  }
}

function membersOf(g: Galaxy): FormMembers {
  const n = g.count
  const px = new Float64Array(n)
  const py = new Float64Array(n)
  const pw = new Float64Array(n).fill(1)
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996
    const r = g.radius * Math.sqrt((k + 0.5) / n)
    px[k] = g.cx + r * Math.cos(a)
    py[k] = g.cy + 0.6 * r * Math.sin(a)
  }
  return { uid: g.uid, n, px, py, pw }
}

describe('galaxy form draw budget', () => {
  test(`${GALAXIES} galaxies in view draw with a median under ${MEDIAN_LIMIT_MS} ms a frame`, () => {
    const galaxies = Array.from({ length: GALAXIES }, (_, k) => galaxyOf(k))
    const members = galaxies.map(membersOf)
    const camera = new Camera()
    camera.setView(WIDTH, HEIGHT)
    camera.zoom = 0.04
    const fb = new Framebuffer(WIDTH, HEIGHT)
    const clouds = new CloudLayer()
    clouds.ensure(WIDTH, HEIGHT)
    const forms = new GalaxyForms()
    for (let f = 0; f < 10; f++) {
      forms.update(galaxies, members, f / 60)
      forms.draw(fb, camera, 1, 1, clouds)
    }
    const times: number[] = []
    for (let f = 0; f < FRAMES; f++) {
      fb.clear(C.void)
      clouds.clear()
      const start = performance.now()
      forms.update(galaxies, members, (10 + f) / 60)
      forms.draw(fb, camera, 1, 1, clouds)
      times.push(performance.now() - start)
    }
    times.sort((a, b) => a - b)
    expect(forms.count).toBe(GALAXIES)
    expect(forms.drawnPixels).toBeGreaterThan(GALAXIES * 10)
    expect(times[Math.floor(FRAMES / 2)]).toBeLessThan(MEDIAN_LIMIT_MS)
  })
})
