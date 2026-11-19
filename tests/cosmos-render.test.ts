import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { ClusterFinder, summarize, type GalaxySource } from '../src/galaxies/cluster'
import { Camera, FollowCentre, ViewGlide } from '../src/render/camera'
import { FrameClock, type FrameSource } from '../src/render/frameClock'
import { SceneRenderer } from '../src/render/scene'
import { ImagedPositions, nearImage, wrapCoord } from '../src/render/period'
import type { BodyView } from '../src/render/view'
import type { Galaxy } from '../src/galaxies/tracker'
import { Kind } from '../src/sim/bodies'

const P = 100

function frameOf(time: number, xs: number[], ys: number[], period: number): FrameSource {
  return {
    time,
    epochTime: time,
    effectiveSpeed: 0,
    count: xs.length,
    id: Uint32Array.from(xs.map((_, i) => i + 1)),
    x: Float64Array.from(xs),
    y: Float64Array.from(ys),
    period,
  }
}

function screenX(worldX: number, camX: number, zoom: number): number {
  return (nearImage(worldX, camX, P) - camX) * zoom
}

function fnv(bytes: Uint8Array | Uint8ClampedArray): number {
  let h = 0x811c9dc5
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i]
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

describe('cosmos render and camera', () => {
  test('a body moving across the seam draws continuously (no jump larger than its step)', () => {
    const clock = new FrameClock()
    const camX = 99.5
    const zoom = 10
    let prev: number | null = null
    let worst = 0
    for (let k = 0; k < 8; k++) {
      const raw = wrapCoord(99 + 0.3 * k, 0, P)
      clock.push(frameOf(k * 0.1, [raw], [50], P))
      const s = clock.sample(k * 1000)
      expect(s).not.toBeNull()
      const sx = screenX(s!.x[0], camX, zoom)
      if (prev !== null) {
        worst = Math.max(worst, Math.abs(sx - prev))
      }
      prev = sx
    }
    expect(worst).toBeLessThanOrEqual(0.3 * zoom + 1e-9)
  })

  test('a window re-centre causes no on-screen jump', () => {
    const camX = 50
    const zoom = 4
    const clock = new FrameClock()
    clock.push(frameOf(0, [50], [0], P))
    clock.push(frameOf(0.1, [50.1 - P], [0], P))
    const relabelled = clock.sample(0)!
    const plain = new FrameClock()
    plain.push(frameOf(0, [50], [0], P))
    plain.push(frameOf(0.1, [50.1], [0], P))
    const direct = plain.sample(0)!
    expect(screenX(relabelled.x[0], camX, zoom)).toBeCloseTo(screenX(direct.x[0], camX, zoom), 9)
    expect(screenX(relabelled.x[0], camX, zoom)).toBeCloseTo(0.1 * zoom, 9)
  })

  test('a galaxy straddling the seam has one centre and one outline', () => {
    const background = 196
    const galaxy = 16
    const n = background + galaxy
    const x = new Float64Array(n)
    const y = new Float64Array(n)
    const kind = new Uint8Array(n)
    const id = new Uint32Array(n)
    const mass = new Float64Array(n)
    const age = new Float64Array(n)
    const vx = new Float64Array(n)
    const vy = new Float64Array(n)
    for (let k = 0; k < background; k++) {
      x[k] = (k % 14) * (P / 14) + 3.5
      y[k] = Math.floor(k / 14) * (P / 14) + 3.5
    }
    for (let k = 0; k < galaxy; k++) {
      const i = background + k
      x[i] = wrapCoord(96 + 0.5 * k, 0, P)
      y[i] = 50
    }
    for (let i = 0; i < n; i++) {
      kind[i] = Kind.Star
      id[i] = i + 1
      mass[i] = 1
      age[i] = 1
    }
    const source: GalaxySource = { count: n, id, kind, x, y, vx, vy, mass, age, period: P, originX: 0, originY: 0 }
    const clusters = new ClusterFinder().find(source)
    const big = clusters.filter((c) => c.some((i) => i >= background))
    expect(big.length).toBe(1)
    expect(big[0].filter((i) => i >= background).length).toBe(galaxy)
    const sum = summarize(source, big[0])
    const cxWrapped = Math.min(Math.abs(sum.cx - P * Math.round(sum.cx / P)), P)
    expect(cxWrapped).toBeLessThan(1.5)
    expect(sum.radius).toBeLessThan(6)

    const flat: GalaxySource = { ...source, period: 0 }
    const split = new ClusterFinder().find(flat).filter((c) => c.some((i) => i >= background))
    expect(split.length).toBe(2)
  })

  test('follow crosses the seam', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    const follow = new FollowCentre()
    let prev: number | null = null
    for (let k = 0; k < 12; k++) {
      const raw = wrapCoord(97 + 0.5 * k, 0, P)
      const tx = nearImage(raw, camera.x, P)
      follow.follow('body', tx, 50, camera, 10000 * (k + 1))
      if (k >= 2) {
        expect(Math.abs(camera.x - prev!)).toBeLessThanOrEqual(0.5 + 1e-9)
      }
      prev = camera.x
    }
    expect(camera.x).toBeCloseTo(2.5, 9)
  })

  test('min zoom in cosmos is capped at one box and relaxes as L grows', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    camera.setPeriod(3600)
    const at3600 = camera.minZoom
    expect(at3600).toBeCloseTo(800 / 3600, 12)
    camera.zoomAt(400, 300, 1e-6)
    expect(camera.zoom).toBeCloseTo(800 / 3600, 9)
    expect(Math.max(camera.viewW, camera.viewH) / camera.zoom).toBeCloseTo(3600, 6)
    camera.setPeriod(3600 * 5)
    expect(camera.minZoom).toBeLessThan(at3600)
    expect(camera.minZoom).toBeCloseTo(800 / 18000, 12)
    camera.setPeriod(0)
    const off = new Camera()
    off.setView(800, 600)
    expect(camera.minZoom).toBeCloseTo(off.minZoom, 12)
  })

  test('the view never shows more than one box: after setPeriod and through a bang glide the zoom stays at or above max(viewW, viewH) / L', () => {
    const camera = new Camera()
    camera.setView(1280, 800)
    camera.zoom = 0.2
    camera.setPeriod(3600)
    const floor = Math.max(camera.viewW, camera.viewH) / 3600
    expect(camera.zoom).toBeCloseTo(floor, 12)

    const glide = new ViewGlide()
    glide.start({ x: 0, y: 0, zoom: camera.zoom }, 0)
    const goal = { x: 1200, y: -400, zoom: 0.05 }
    let steps = 0
    for (let t = 0; t <= 800; t += 16) {
      camera.setPeriod(3600)
      camera.holdPeriodFloor()
      const pose = glide.step(t, goal)
      if (pose) {
        camera.setPose(pose)
      }
      camera.holdPeriodFloor()
      expect(camera.zoom).toBeGreaterThanOrEqual(floor - 1e-12)
      steps++
    }
    expect(steps).toBeGreaterThan(40)
    expect(camera.zoom).toBeCloseTo(floor, 12)

    const off = new Camera()
    off.setView(1280, 800)
    off.zoom = 0.2
    off.holdPeriodFloor()
    expect(off.zoom).toBe(0.2)
  })

  test('cosmos off draws identically', () => {
    expect(nearImage(12.5, 99, 0)).toBe(12.5)
    expect(wrapCoord(12.5, 0, 0)).toBe(12.5)
    const images = new ImagedPositions()
    images.take(2, [1.5, -3], [4, 5], 0, 0, 0)
    expect(Array.from(images.x.subarray(0, 2))).toEqual([1.5, -3])

    const xs = [-60, -20, 10, 40, 70, 25, -35, 5, 300, -210, 95, 120]
    const ys = [-30, 20, -10, 35, 5, -45, 50, 60, -40, 80, -130, 150]
    const n = xs.length
    const view: BodyView = {
      count: n,
      kind: Array.from({ length: n }, (_, i) => (i % 4 === 3 ? Kind.Planet : Kind.Star)),
      x: Float64Array.from(xs),
      y: Float64Array.from(ys),
      radius: Float64Array.from(xs.map((_, i) => 1.2 + (i % 3) * 0.4)),
      mass: Float64Array.from(xs.map((_, i) => 6 + i * 2)),
      id: Float64Array.from(xs.map((_, i) => i + 1)),
      flags: Float64Array.from(xs.map(() => 0)),
    }
    const galaxy: Galaxy = {
      uid: 1, name: 'Testia', tag: 'T', anchorId: 1, count: 8, members: new Set<number>(), cx: 0, cy: 0, vx: 0, vy: 0,
      stellarMass: 3000, stars: 8, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0, radius: 120, morph: 'DISC', vOverSigma: 1,
      axisRatio: 1, size: 'STANDARD', established: true,
    }
    const expected = [3545316466, 4033459639, 4213648852]
    const cases: [number, Galaxy[] | undefined][] = [
      [0.5, undefined],
      [1.3, [galaxy]],
      [new Camera().minZoom, [galaxy]],
    ]
    cases.forEach(([zoom, galaxies], k) => {
      const cam = new Camera()
      cam.setView(240, 160)
      cam.zoom = zoom
      cam.x = 12
      cam.y = -7
      const scene = new SceneRenderer(240, 160, 3)
      scene.draw(view, cam, { epoch: 'cosmos', time: 0, realTime: 0.7, showDarkMatter: false, galaxies: galaxies ? [...galaxies] : undefined })
      expect((fnv(scene.fb.pixels) ^ fnv(scene.clouds.rgba)) >>> 0).toBe(expected[k])
    })
    expect(ART_SCALE).toBeGreaterThan(0)
  })
})
