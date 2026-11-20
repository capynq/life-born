import { describe, expect, test } from 'bun:test'
import { Camera, FollowCentre, ViewGlide, type ViewPose } from '../src/render/camera'
import { Z0 } from '../src/render/closeup'
import { moonOrbitsBlendPx, moonBoundPx, planetRadiusPx } from '../src/render/planets'
import { bodyRadiusPx } from '../src/render/closeup'
import { moonWorldOrbit } from '../src/render/closeScene'
import { systemOfStar } from '../src/systems'

const VIEW_W = 427
const VIEW_H = 240
const CLOSE_MAX = 60000

interface P {
  x: number
  y: number
}

function screenOf(p: P, pose: ViewPose): P {
  return { x: (p.x - pose.x) * pose.zoom + VIEW_W / 2, y: (p.y - pose.y) * pose.zoom + VIEW_H / 2 }
}

function onCanvas(p: P, pose: ViewPose, pad = 0): boolean {
  const s = screenOf(p, pose)
  return s.x >= pad && s.x <= VIEW_W - pad && s.y >= pad && s.y <= VIEW_H - pad
}

interface Drive {
  poses: { t: number; pose: ViewPose; a: P; b: P; widest: boolean }[]
  endPose: ViewPose | null
}

/* Drives one close-up body switch the way main.ts does: the start view rides body a, the goal is body b, both live. */
function drive(a0: P, b0: P, velocity: (p: P, t: number) => P, z0: number): Drive {
  const env = { period: 0, viewMin: Math.min(VIEW_W, VIEW_H), minZoom: 1 }
  const glide = new ViewGlide()
  const poses: Drive['poses'] = []
  let pose: ViewPose | null = { x: a0.x, y: a0.y, zoom: z0 }
  glide.start(pose, 0, a0)
  for (let t = 8; glide.active; t += 8) {
    const a = velocity(a0, t / 1000)
    const b = velocity(b0, t / 1000)
    const next = glide.step(t, { x: b.x, y: b.y, zoom: CLOSE_MAX }, env, a)
    if (next === null) {
      break
    }
    pose = next
    poses.push({ t, pose: next, a, b, widest: glide.pastWidest })
  }
  return { poses, endPose: pose }
}

describe('co-moving travel with a moving target', () => {
  test('from the widest point on, the target stays on canvas, and both bodies are in view at the widest point', () => {
    const a0 = { x: 0, y: 0 }
    const b0 = { x: 0.9, y: 0.25 }
    const drift = { x: 17.5, y: 6 }
    const move = (p: P, t: number): P => ({ x: p.x + drift.x * t, y: p.y + drift.y * t })
    const run = drive(a0, b0, move, 27000)
    const after = run.poses.filter((s) => s.widest)
    expect(after.length).toBeGreaterThan(5)
    expect(onCanvas(after[0].a, after[0].pose, 0)).toBe(true)
    expect(onCanvas(after[0].b, after[0].pose, 0)).toBe(true)
    for (const s of after) {
      expect(onCanvas(s.b, s.pose, 0)).toBe(true)
    }
  })

  test('the target stays on canvas with a relative drift', () => {
    const a0 = { x: 0, y: 0 }
    const b0 = { x: 0.6, y: 0 }
    const move = (p: P, t: number): P => (p === a0 ? { x: p.x + 10 * t, y: p.y } : { x: p.x + 12 * t, y: p.y + 2 * t })
    const run = drive(a0, b0, move, 27000)
    for (const s of run.poses.filter((q) => q.widest)) {
      expect(onCanvas(s.b, s.pose, 0)).toBe(true)
    }
  })

  test('the start view stays on the old body while it moves', () => {
    const a0 = { x: 3, y: -2 }
    const b0 = { x: 3.4, y: -1.8 }
    const move = (p: P, t: number): P => ({ x: p.x + 40 * t, y: p.y - 25 * t })
    const run = drive(a0, b0, move, 27000)
    const first = run.poses[0]
    expect(Math.hypot((first.a.x - first.pose.x) * first.pose.zoom, (first.a.y - first.pose.y) * first.pose.zoom)).toBeLessThan(1)
  })
})

describe('arrival hands off to the follow pose', () => {
  test('the final pose equals the follow pose with zero offset', () => {
    const a0 = { x: 0, y: 0 }
    const b0 = { x: 0.9, y: 0.25 }
    const move = (p: P, t: number): P => ({ x: p.x + 17.5 * t, y: p.y + 6 * t })
    const run = drive(a0, b0, move, 27000)
    const arrival = run.poses.at(-1)!
    const bNow = move(b0, arrival.t / 1000)
    expect(arrival.pose.x).toBeCloseTo(bNow.x, 9)
    expect(arrival.pose.y).toBeCloseTo(bNow.y, 9)
    const follow = new FollowCentre()
    const cam = new Camera()
    cam.setView(VIEW_W, VIEW_H)
    cam.x = arrival.pose.x
    cam.y = arrival.pose.y
    cam.zoom = arrival.pose.zoom
    follow.adopt('p-b')
    follow.follow('p-b', bNow.x, bNow.y, cam, arrival.t)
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
})
