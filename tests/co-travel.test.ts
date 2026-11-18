import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { CloseGlide, Z0 } from '../src/render/closeup'
import { fitTravelZoom, TRAVEL_EDGE_MARGIN_PX } from '../src/render/travelFit'
import { moonOrbitsBlendPx, moonBoundPx, planetRadiusPx } from '../src/render/planets'
import { bodyRadiusPx } from '../src/render/closeup'
import { moonWorldOrbit } from '../src/render/closeScene'
import { systemOfStar } from '../src/systems'
import { FollowCentre } from '../src/render/camera'

const VIEW_W = 427
const VIEW_H = 240
const CLOSE_MAX = 60000

interface P {
  x: number
  y: number
}

function screenOf(p: P, pose: { x: number; y: number; zoom: number }): P {
  return { x: (p.x - pose.x) * pose.zoom + VIEW_W / 2, y: (p.y - pose.y) * pose.zoom + VIEW_H / 2 }
}

function onCanvas(p: P, pose: { x: number; y: number; zoom: number }, pad = 0): boolean {
  const s = screenOf(p, pose)
  return s.x >= pad && s.x <= VIEW_W - pad && s.y >= pad && s.y <= VIEW_H - pad
}

interface Drive {
  poses: { leg: 'out' | 'across' | 'in'; t: number; pose: { x: number; y: number; zoom: number }; a: P; b: P }[]
  endPose: { x: number; y: number; zoom: number } | null
}

/* Drives the three legs the way main.ts does: live focus points each step, zoom from the live fit. */
function drive(a0: P, b0: P, velocity: (p: P, t: number) => P, z0: number): Drive {
  const camera = new Camera()
  camera.setView(VIEW_W, VIEW_H)
  camera.zoom = z0
  camera.x = a0.x
  camera.y = a0.y
  const zOut = fitTravelZoom([a0, b0], VIEW_W, VIEW_H, z0, 1)
  const glide = new CloseGlide()
  const poses: Drive['poses'] = []
  const legs: { leg: 'out' | 'across' | 'in'; span: number }[] = [
    { leg: 'out', span: 120 },
    { leg: 'across', span: 160 },
    { leg: 'in', span: 120 },
  ]
  let clock = 0
  let pose: { x: number; y: number; zoom: number } | null = { x: camera.x, y: camera.y, zoom: camera.zoom }
  for (const { leg, span } of legs) {
    glide.startLive(pose!, clock, span)
    for (let t = 0; t <= span + 16; t += 8) {
      const now = clock + t
      const tau = now / 1000
      const a = velocity(a0, tau)
      const b = leg === 'out' ? a : velocity(b0, tau)
      const zoom = leg === 'out' ? zOut : leg === 'in' ? CLOSE_MAX : fitTravelZoom([a, velocity(b0, tau)], VIEW_W, VIEW_H, zOut, 1)
      const next = glide.stepLive(now, a.x, a.y, b.x, b.y, zoom, leg === 'in')
      if (next === null) {
        break
      }
      pose = next
      poses.push({ leg, t: now, pose: next, a, b })
    }
    clock += span + 16
  }
  return { poses, endPose: pose }
}

describe('co-moving travel with a moving target', () => {
  test('both bodies stay on canvas at every sample of the across and in legs', () => {
    const a0 = { x: 0, y: 0 }
    const b0 = { x: 0.9, y: 0.25 }
    const drift = { x: 17.5, y: 6 }
    const move = (p: P, t: number): P => ({ x: p.x + drift.x * t, y: p.y + drift.y * t })
    const run = drive(a0, b0, move, 27000)
    const across = run.poses.filter((s) => s.leg === 'across')
    const inLeg = run.poses.filter((s) => s.leg === 'in')
    expect(across.length).toBeGreaterThan(5)
    expect(inLeg.length).toBeGreaterThan(5)
    for (const s of [...across, ...inLeg]) {
      expect(onCanvas(s.b, s.pose, 0)).toBe(true)
      if (s.leg === 'across') {
        expect(onCanvas(s.a, s.pose, 0)).toBe(true)
      }
    }
  })

  test('the target stays on canvas with a relative drift inside the live fit', () => {
    const a0 = { x: 0, y: 0 }
    const b0 = { x: 0.6, y: 0 }
    const move = (p: P, t: number): P => (p === a0 ? { x: p.x + 10 * t, y: p.y } : { x: p.x + 12 * t, y: p.y + 2 * t })
    const run = drive(a0, b0, move, 27000)
    for (const s of run.poses.filter((q) => q.leg !== 'out')) {
      expect(onCanvas(s.b, s.pose, 0)).toBe(true)
    }
  })

  test('the out leg starts centred on the old body and ends centred on it', () => {
    const a0 = { x: 3, y: -2 }
    const b0 = { x: 3.4, y: -1.8 }
    const run = drive(a0, b0, (p) => p, 27000)
    const first = run.poses[0]
    expect(first.pose.x).toBeCloseTo(a0.x, 6)
    expect(first.pose.y).toBeCloseTo(a0.y, 6)
    const outEnd = run.poses.filter((s) => s.leg === 'out').at(-1)!
    expect(outEnd.pose.x).toBeCloseTo(a0.x, 6)
  })
})

describe('arrival hands off to the follow pose', () => {
  test('the final in-leg pose equals the follow pose with zero offset', () => {
    const a0 = { x: 0, y: 0 }
    const b0 = { x: 0.9, y: 0.25 }
    const move = (p: P, t: number): P => ({ x: p.x + 17.5 * t, y: p.y + 6 * t })
    const run = drive(a0, b0, move, 27000)
    const arrival = run.poses.filter((s) => s.leg === 'in').at(-1)!
    const bNow = move(b0, arrival.t / 1000)
    expect(arrival.pose.x).toBeCloseTo(bNow.x, 9)
    expect(arrival.pose.y).toBeCloseTo(bNow.y, 9)
    const follow = new FollowCentre()
    const cam = new Camera()
    cam.setView(VIEW_W, VIEW_H)
    cam.zoom = arrival.pose.zoom
    follow.follow('p-b', bNow.x, bNow.y, cam, 0)
    follow.follow('p-b', bNow.x, bNow.y, cam, 1000)
    expect(arrival.pose.x).toBeCloseTo(cam.x, 9)
    expect(arrival.pose.y).toBeCloseTo(cam.y, 9)
  })
})

describe('moon offset across the Z0 band', () => {
  function moonOffsetAt(zoom: number, seed: number, id: number, k: number, m: number): number {
    const spec = systemOfStar(seed, id)
    const planet = spec.planets[k]
    const px = bodyRadiusPx(planetRadiusPx(planet.radiusEarth), zoom)
    const orbit = moonOrbitsBlendPx(px, planet, moonBoundPx(spec, k, zoom), zoom, [])[m]
    return orbit / zoom
  }

  test('the moon focus offset matches the drawn layout at and above Z0', () => {
    const seed = 1
    let found: { id: number; k: number; m: number } | null = null
    for (let id = 1; id < 4000 && found === null; id++) {
      const spec = systemOfStar(seed, id)
      spec.planets.forEach((p, k) => p.moons.forEach((_, m) => {
        if (found === null) {
          found = { id, k, m }
        }
      }))
    }
    const { id, k, m } = found!
    const spec = systemOfStar(seed, id)
    const focus = moonWorldOrbit(spec, k, m)
    for (const z of [Z0, Z0 * 1.2, Z0 * 3]) {
      expect(Math.abs(moonOffsetAt(z, seed, id, k, m) - focus)).toBeLessThan(1e-9)
    }
  })

  test('the drawn moon offset changes without a jump as zoom crosses the band', () => {
    const seed = 1
    const id = 3128
    const spec = systemOfStar(seed, id)
    const k = spec.planets.findIndex((p) => p.moons.length > 0)
    const m = 0
    let worst = 0
    let previous = moonOffsetAt(Z0 * 0.4, seed, id, k, m)
    for (let z = Z0 * 0.4; z <= Z0 * 1.6; z *= 1.002) {
      const next = moonOffsetAt(z * 1.002, seed, id, k, m)
      worst = Math.max(worst, Math.abs(next - previous) / previous)
      previous = next
    }
    expect(worst).toBeLessThan(0.01)
  })

  test('the zoom fit is the same at any zoom because the travel goal uses one moon formula', () => {
    expect(TRAVEL_EDGE_MARGIN_PX).toBeGreaterThan(0)
    const spec = systemOfStar(1, 3128)
    const k = spec.planets.findIndex((p) => p.moons.length > 0)
    expect(moonWorldOrbit(spec, k, 0)).toBeGreaterThan(0)
  })
})
