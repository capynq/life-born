import { describe, expect, test } from 'bun:test'
import { Camera, FollowCentre, FollowMemory, ViewGlide, flightMs, glideProgress, glideSlope, panPathLength, type FlyEnv, type ViewPose } from '../src/render/camera'
import { CloseGlide } from '../src/render/closeup'

const DT = 16
const DEEP_ZOOM = 21000
const ORBIT_RADIUS = 0.4
const ORBIT_RATE = 0.9

function bodyAt(t: number): { x: number; y: number } {
  const a = ORBIT_RATE * (t / 1000)
  return { x: -1893 + ORBIT_RADIUS * Math.cos(a), y: -3104 + ORBIT_RADIUS * Math.sin(a) }
}

function repressWorst(rebase: boolean): number {
  const camera = new Camera()
  camera.setView(1280, 800)
  camera.maxZoom = DEEP_ZOOM
  const first = bodyAt(0)
  camera.x = first.x
  camera.y = first.y
  camera.zoom = DEEP_ZOOM
  const glide = new CloseGlide()
  let worst = 0
  let last = first
  for (let t = DT; t <= 1500; t += DT) {
    const body = bodyAt(t)
    if (t === DT * 4) {
      glide.start(camera.pose(), body.x, body.y, DEEP_ZOOM, t - DT, 900, true)
    }
    camera.x += body.x - last.x
    camera.y += body.y - last.y
    last = body
    if (glide.active) {
      const pose = glide.step(t, body.x, body.y, rebase ? camera : undefined)
      if (pose) {
        camera.setPose(pose)
      }
    } else {
      camera.x = body.x
      camera.y = body.y
    }
    if (t >= DT * 4) {
      worst = Math.max(worst, Math.hypot(camera.worldToScreenX(body.x) - 640, camera.worldToScreenY(body.y) - 400))
    }
  }
  return worst
}

describe('re-pressing the target already followed at close zoom', () => {
  test('a close-up glide that starts between frames keeps an orbiting body still', () => {
    expect(repressWorst(true)).toBeLessThan(3)
  })

  test('without carrying the start the same press lurches by the body motion of one frame', () => {
    expect(repressWorst(false)).toBeGreaterThan(50)
  })

  test('the carried start applies only to the first step', () => {
    const glide = new CloseGlide()
    glide.start({ x: 0, y: 0, zoom: 100 }, 0, 0, 100, 0, 1000, true)
    glide.step(16, 0, 0, { x: 0, y: 0 })
    const pose = glide.step(32, 0, 0, { x: 5, y: 5 })
    expect(pose?.x).toBeCloseTo(0, 9)
    expect(pose?.y).toBeCloseTo(0, 9)
  })
})

describe('following again after letting go', () => {
  test('a followed target is not fresh, a different one is', () => {
    const memory = new FollowMemory()
    memory.set('p1:2')
    expect(memory.fresh('p1:2')).toBe(false)
    expect(memory.fresh('p1:3')).toBe(true)
  })

  test('letting go forgets the target, so following it again is a fresh engagement', () => {
    const memory = new FollowMemory()
    memory.set('p1:2')
    memory.forget()
    expect(memory.key).toBeNull()
    expect(memory.fresh('p1:2')).toBe(true)
  })

  test('the first follow of an off-centre target settles over the flight time, a few px per frame', () => {
    const camera = new Camera()
    camera.setView(1280, 800)
    camera.zoom = 1
    camera.x = 0
    camera.y = 0
    const target = { x: 340, y: 200 }
    const distance = Math.hypot(target.x, target.y)
    const span = flightMs(panPathLength(distance / 800))
    const follow = new FollowCentre()
    let last = { x: camera.worldToScreenX(target.x), y: camera.worldToScreenY(target.y) }
    let worst = 0
    for (let t = DT; t <= span + 2 * DT; t += DT) {
      follow.follow('p9:1', target.x, target.y, camera, t, span)
      const now = { x: camera.worldToScreenX(target.x), y: camera.worldToScreenY(target.y) }
      worst = Math.max(worst, Math.hypot(now.x - last.x, now.y - last.y))
      last = now
    }
    expect(span).toBeGreaterThanOrEqual(1000)
    expect(worst).toBeLessThan(12)
    expect(Math.hypot(last.x - 640, last.y - 400)).toBeLessThan(1e-6)
  })
})

describe('re-pressing while a flight is under way', () => {
  const env: FlyEnv = { period: 0, viewMin: 800, minZoom: 0 }
  const A = { x: 0, y: 0 }
  const B = { x: 140, y: 30 }
  const C = { x: -60, y: 90 }

  function screenStep(pose: ViewPose, last: ViewPose, point: { x: number; y: number }): { dx: number; dy: number } {
    return {
      dx: (point.x - pose.x) * pose.zoom - (point.x - last.x) * last.zoom,
      dy: (point.y - pose.y) * pose.zoom - (point.y - last.y) * last.zoom,
    }
  }

  function redirect(to: { x: number; y: number }): { before: number; after: number; change: number; arrived: boolean } {
    const glide = new ViewGlide()
    const start: ViewPose = { x: A.x, y: A.y, zoom: 4 }
    glide.start(start, 0)
    let last = start
    let pose = start
    let steps: { dx: number; dy: number }[] = []
    let t = 0
    for (t = DT; t <= 520; t += DT) {
      pose = glide.step(t, { x: B.x, y: B.y, zoom: 4 }, env) ?? pose
      steps.push(screenStep(pose, last, B))
      last = pose
    }
    const before = steps[steps.length - 1]
    glide.start(pose, t)
    steps = []
    let arrived = false
    for (let u = t + DT; u <= t + 8000 && glide.active; u += DT) {
      pose = glide.step(u, { x: to.x, y: to.y, zoom: 4 }, env) ?? pose
      steps.push(screenStep(pose, last, B))
      last = pose
    }
    arrived = !glide.active && Math.hypot(pose.x - to.x, pose.y - to.y) < 1e-9
    const after = steps[0]
    return { before: Math.hypot(before.dx, before.dy), after: Math.hypot(after.dx, after.dy), change: Math.hypot(after.dx - before.dx, after.dy - before.dy), arrived }
  }

  test('a flight redirected to a new target keeps its speed and heading through the press', () => {
    const r = redirect(C)
    expect(r.before).toBeGreaterThan(5)
    expect(r.change).toBeLessThan(r.before * 0.2)
    expect(r.arrived).toBe(true)
  })

  test('a flight turned back toward where it began does not snap to a new speed', () => {
    const r = redirect(A)
    expect(r.change).toBeLessThan(r.before * 0.25)
    expect(r.arrived).toBe(true)
  })

  test('a flight redirected to a target close by brakes within the new flight instead of stepping its speed', () => {
    const r = redirect({ x: B.x - 20, y: B.y - 8 })
    expect(r.change).toBeLessThan(r.before * 0.25)
    expect(r.arrived).toBe(true)
  })

  test('the progress curve leaves at the handed speed and arrives at rest', () => {
    for (const lead of [0, 0.7, 2, 3]) {
      expect(glideProgress(0, lead)).toBe(0)
      expect(glideProgress(1, lead)).toBe(1)
      expect(glideSlope(0, lead)).toBeCloseTo(lead, 12)
      expect(glideSlope(1, lead)).toBeCloseTo(0, 12)
      let last = 0
      for (let t = 0.01; t <= 1; t += 0.01) {
        const p = glideProgress(t, lead)
        expect(p).toBeGreaterThanOrEqual(last - 1e-12)
        last = p
      }
    }
  })

  test('a flight from standing still is unchanged: the plain smoothstep', () => {
    expect(glideProgress(0.3, 0)).toBeCloseTo(0.3 * 0.3 * (3 - 0.6), 12)
  })
})
