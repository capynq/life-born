import { describe, expect, test } from 'bun:test'
import { scaledExpansion } from '../src/features/world'
import { ART_SCALE } from '../src/config'
import { Camera, NEAR_FLOOR_ZOOM } from '../src/render/camera'
import { CloudLayer } from '../src/render/cloudLayer'
import { SceneRenderer, farZoomOf, starLodAlpha } from '../src/render/scene'
import type { BodyView } from '../src/render/view'
import type { Galaxy } from '../src/galaxies/tracker'
import { layoutGalaxyLabels, type GalaxyLabel } from '../src/galaxies/labels'
import { Flag, Kind } from '../src/sim/bodies'

const WIDTH = 240
const HEIGHT = 160
const NEAR_ZOOM = 0.5
const NEAR_CHECKSUM = 1045179976
const ART_W = Math.ceil(1280 / ART_SCALE)
const ART_H = Math.ceil(800 / ART_SCALE)
const WORLD_R = scaledExpansion().boundaryRadius

function fnv(bytes: Uint8Array | Uint8ClampedArray): number {
  let h = 0x811c9dc5
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i]
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

function smallScene(): BodyView {
  const xs = [-60, -20, 10, 40, 70, 25, -35, 5]
  const ys = [-30, 20, -10, 35, 5, -45, 50, 60]
  const n = xs.length
  return {
    count: n,
    kind: Array.from({ length: n }, () => Kind.Star),
    x: Float64Array.from(xs),
    y: Float64Array.from(ys),
    radius: Float64Array.from(xs.map((_, i) => 1.2 + (i % 3) * 0.4)),
    mass: Float64Array.from(xs.map((_, i) => 6 + i * 2)),
    id: Float64Array.from(xs.map((_, i) => i + 1)),
    flags: Float64Array.from(xs.map(() => 0)),
  }
}

function starField(count: number): BodyView {
  const x = new Float64Array(count)
  const y = new Float64Array(count)
  const radius = new Float64Array(count)
  const mass = new Float64Array(count)
  const id = new Float64Array(count)
  const flags = new Float64Array(count)
  for (let i = 0; i < count; i++) {
    x[i] = Math.cos(i * 12.9898) * 1500
    y[i] = Math.sin(i * 78.233) * 1500
    radius[i] = 1.5
    mass[i] = 6
    id[i] = i + 1
  }
  return { count, kind: Array.from({ length: count }, () => Kind.Star), x, y, radius, mass, id, flags }
}

function galaxyAt(cx: number, cy: number, radius: number, count: number, stellarMass: number, uid = 1): Galaxy {
  return {
    uid,
    name: 'Testia',
    tag: 'T',
    anchorId: 1,
    count,
    members: new Set<number>(),
    cx,
    cy,
    vx: 0,
    vy: 0,
    stellarMass,
    stars: count,
    whiteDwarfs: 0,
    neutronStars: 0,
    blackHoles: 0,
    radius,
    morph: 'DISC',
    vOverSigma: 1,
    axisRatio: 1,
    size: 'STANDARD',
    established: true,
  }
}

function cameraAt(zoom: number, w = WIDTH, h = HEIGHT): Camera {
  const cam = new Camera()
  cam.setView(w, h)
  cam.zoom = zoom
  return cam
}

describe('zoom lod', () => {
  test('the whole world fits at min zoom', () => {
    const cam = new Camera()
    cam.setView(ART_W, ART_H)
    const z = cam.minZoom
    cam.zoom = z
    cam.x = 0
    cam.y = 0
    expect(cam.worldToScreenX(-WORLD_R)).toBeGreaterThanOrEqual(0)
    expect(cam.worldToScreenX(WORLD_R)).toBeLessThanOrEqual(ART_W)
    expect(cam.worldToScreenY(-WORLD_R)).toBeGreaterThanOrEqual(0)
    expect(cam.worldToScreenY(WORLD_R)).toBeLessThanOrEqual(ART_H)
    const span = 2 * WORLD_R * z
    expect(span).toBeLessThanOrEqual(Math.min(ART_W, ART_H))
    expect(span).toBeGreaterThanOrEqual(0.8 * Math.min(ART_W, ART_H))
  })

  test('near zoom draws exactly as before', () => {
    const scene = new SceneRenderer(WIDTH, HEIGHT, 3)
    scene.draw(smallScene(), cameraAt(NEAR_ZOOM), { epoch: 'cosmos', time: 0, realTime: 0.7, showDarkMatter: false })
    const checksum = fnv(scene.fb.pixels) ^ fnv(scene.clouds.rgba)
    expect(checksum >>> 0).toBe(NEAR_CHECKSUM)
  })

  test('far zoom draws galaxy glows and keeps the stars as real points of light', () => {
    const galaxies = [galaxyAt(0, 0, 150, 300, 3000)]
    const far = cameraAt(new Camera().minZoom, ART_W, ART_H)
    const state = { epoch: 'cosmos' as const, time: 0, realTime: 0.7, showDarkMatter: false, galaxies }
    const withStars = new SceneRenderer(ART_W, ART_H, 4)
    withStars.draw(starField(400), far, state)
    const glowOnly = new SceneRenderer(ART_W, ART_H, 4)
    glowOnly.draw({ count: 0, kind: [], x: new Float64Array(0), y: new Float64Array(0), radius: new Float64Array(0) }, far, state)

    expect(farZoomOf(galaxies)).toBeGreaterThan(0)
    expect(starLodAlpha(far.zoom, farZoomOf(galaxies))).toBe(0)
    expect(Buffer.from(withStars.fb.pixels).equals(Buffer.from(glowOnly.fb.pixels))).toBe(false)
    expect(withStars.clouds.active).toBe(true)
    let peak = 0
    for (let i = 3; i < withStars.clouds.rgba.length; i += 4) {
      peak = Math.max(peak, withStars.clouds.rgba[i])
    }
    expect(peak).toBeGreaterThan(0)
  })

  test('far zoom hides rogue planets and keeps the galaxy label of a small glow', () => {
    const galaxies = [galaxyAt(0, 0, 100, 300, 3000)]
    const far = cameraAt(new Camera().minZoom, ART_W, ART_H)
    const rogue: BodyView = { count: 1, kind: [Kind.Planet], x: [0], y: [0], radius: [0.2], flags: [Flag.Rogue] }
    const state = { epoch: 'cosmos' as const, time: 0, realTime: 0.7, showDarkMatter: false, galaxies }
    const withRogue = new SceneRenderer(ART_W, ART_H, 5)
    withRogue.draw(rogue, far, state)
    const without = new SceneRenderer(ART_W, ART_H, 5)
    without.draw({ count: 0, kind: [], x: new Float64Array(0), y: new Float64Array(0), radius: new Float64Array(0) }, far, state)
    expect(Buffer.from(withRogue.fb.pixels).equals(Buffer.from(without.fb.pixels))).toBe(true)

    const out: GalaxyLabel[] = []
    layoutGalaxyLabels(galaxies, far, out, undefined, null, [], true)
    expect(out.length).toBe(1)
    const tiny = [galaxyAt(0, 0, 0.5, 300, 3000)]
    layoutGalaxyLabels(tiny, far, out, undefined, null, [], false)
    expect(out.length).toBe(0)
  })

  test('the crossfade is continuous: the sprite alpha changes by at most 0.05 per 1% zoom step', () => {
    const far = farZoomOf([galaxyAt(0, 0, 150, 300, 3000)])
    let prev = starLodAlpha(new Camera().minZoom, far)
    let worst = 0
    for (let z = new Camera().minZoom * 1.01; z <= NEAR_FLOOR_ZOOM * 1.2; z *= 1.01) {
      const a = starLodAlpha(z, far)
      worst = Math.max(worst, Math.abs(a - prev))
      prev = a
    }
    expect(worst).toBeLessThanOrEqual(0.05)
    expect(starLodAlpha(far, far)).toBe(1)
    expect(starLodAlpha(far * 0.5, far)).toBe(0)
  })

  test('Vivid deposits more than Normal at low density', () => {
    const peakAt = (level: 'normal' | 'vivid'): number => {
      const layer = new CloudLayer()
      layer.ensure(WIDTH, HEIGHT)
      layer.setLevel(level)
      layer.depositGlow(20, 20, 1, 1, 1, 0.3)
      layer.finish()
      let peak = 0
      for (let i = 3; i < layer.rgba.length; i += 4) {
        peak = Math.max(peak, layer.rgba[i])
      }
      return peak
    }
    expect(peakAt('vivid')).toBeGreaterThan(peakAt('normal'))
  })
})
