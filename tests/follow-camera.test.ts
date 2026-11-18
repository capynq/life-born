import { describe, expect, test } from 'bun:test'
import { Camera, FOLLOW_BLEND_MS, FOLLOW_TRANSFER_MS, FollowCentre, ViewGlide, GLIDE_MS } from '../src/render/camera'
import { FrameClock, KEY_COUNT, MAX_ALPHA, type FrameSource } from '../src/render/frameClock'
import { planetAnchorInto, type Point } from '../src/render/planets'
import { generateSystem, type PlanetSpec } from '../src/systems'

function frameAt(time: number, effectiveSpeed: number, count: number): FrameSource {
  const id = new Uint32Array(count)
  const x = new Float64Array(count)
  const y = new Float64Array(count)
  for (let i = 0; i < count; i++) {
    id[i] = i + 1
    x[i] = Math.cos(time + i) * 10 + i
    y[i] = Math.sin(time * 1.3 + i) * 10
  }
  return { time, epochTime: time, effectiveSpeed, count, id, x, y }
}

describe('follow camera', () => {
  test('after the glide the follow camera sits exactly on the interpolated target', () => {
    const camera = new Camera()
    camera.setView(400, 300)
    const glide = new ViewGlide()
    const from = { x: -50, y: 20, zoom: 1 }
    glide.start(from, 0)
    const goal = { x: 12.5, y: -7.25, zoom: 2 }
    let last = from
    for (let t = 16; t < GLIDE_MS; t += 16) {
      last = glide.step(t, goal) ?? last
    }
    last = glide.step(GLIDE_MS, goal) ?? last
    camera.setPose(last)
    expect(camera.x).toBeCloseTo(goal.x, 9)

    const follow = new FollowCentre()
    const target = { x: 33.125, y: 4.5 }
    const afterBlend = GLIDE_MS + FOLLOW_BLEND_MS + 100
    follow.follow('s1', target.x, target.y, camera, 0)
    follow.follow('s1', target.x, target.y, camera, afterBlend)
    expect(camera.x).toBe(target.x)
    expect(camera.y).toBe(target.y)
    follow.follow('s1', 40, -3, camera, afterBlend + 16)
    expect(camera.x).toBe(40)
    expect(camera.y).toBe(-3)
  })

  test('a changed target blends from the previous centre and settles on the target', () => {
    const camera = new Camera()
    camera.x = 100
    camera.y = 100
    const follow = new FollowCentre()
    follow.follow('s1', 0, 0, camera, 0)
    const start = camera.x
    follow.follow('p1:0', 0, 0, camera, 1000)
    expect(camera.x).toBe(start)
    let previous = camera.x
    for (let t = 1016; t <= 1000 + FOLLOW_BLEND_MS; t += 16) {
      follow.follow('p1:0', 0, 0, camera, t)
      expect(camera.x).toBeLessThanOrEqual(previous + 1e-9)
      previous = camera.x
    }
    follow.follow('p1:0', 0, 0, camera, 1000 + FOLLOW_BLEND_MS)
    expect(camera.x).toBe(0)
  })

  test('a released follow starts a fresh blend when it re-engages', () => {
    const camera = new Camera()
    const follow = new FollowCentre()
    follow.follow('s1', 10, 10, camera, 0)
    follow.release()
    camera.x = 500
    follow.follow('s1', 10, 10, camera, 2000)
    expect(camera.x).toBe(500)
  })
})

describe('frame clock', () => {
  test('sim time is monotonic for uneven frame spacing and arrival timing', () => {
    const clock = new FrameClock()
    let simTime = 0
    let now = 1000
    let seed = 7
    const random = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      return seed / 0x7fffffff
    }
    clock.push(frameAt(simTime, 4, 5))
    let previous = -Infinity
    let samples = 0
    for (let k = 0; k < 400; k++) {
      const steps = random() < 0.2 ? 0 : Math.floor(random() * 4)
      simTime += steps * 0.01
      if (random() < 0.7) {
        clock.push(frameAt(simTime, 4, 5))
      }
      const burst = 1 + Math.floor(random() * 6)
      for (let s = 0; s < burst; s++) {
        now += 1 + random() * 14
        const sample = clock.sample(now)
        expect(sample).not.toBeNull()
        if (sample === null) {
          continue
        }
        expect(sample.time).toBeGreaterThanOrEqual(previous - 1e-12)
        expect(sample.alpha).toBeGreaterThanOrEqual(0)
        expect(sample.alpha).toBeLessThanOrEqual(MAX_ALPHA)
        previous = sample.time
        samples++
      }
    }
    expect(samples).toBeGreaterThan(1000)
    expect(KEY_COUNT).toBeGreaterThanOrEqual(3)
  })

  test('a sample at the newest frame reproduces that frame positions without a sim step', () => {
    const clock = new FrameClock()
    const frame = frameAt(5, 0, 4)
    clock.push(frame)
    const sample = clock.sample(100)
    expect(sample?.time).toBe(5)
    expect(sample?.count).toBe(4)
    expect(sample?.x[2]).toBeCloseTo(frame.x[2], 12)
    expect(sample?.y[3]).toBeCloseTo(frame.y[3], 12)
  })
})

describe('planet anchor', () => {
  test('a planet anchor is the star screen position plus its scaled offset, with one rounding point', () => {
    let planet: PlanetSpec | undefined
    for (let seed = 1; planet === undefined && seed < 200; seed++) {
      planet = generateSystem(seed).planets[0]
    }
    expect(planet).toBeDefined()
    if (planet === undefined) {
      return
    }
    const out: Point = { x: 0, y: 0 }
    const ppw = 37.5
    const cx = 213.5
    const cy = 120.25
    planetAnchorInto(out, cx, cy, ppw, planet, 12.5)
    const again: Point = { x: 0, y: 0 }
    planetAnchorInto(again, cx, cy, ppw, planet, 12.5)
    expect(again.x).toBe(out.x)
    expect(again.y).toBe(out.y)
    const shifted: Point = { x: 0, y: 0 }
    planetAnchorInto(shifted, cx + 2, cy, ppw, planet, 12.5)
    expect(shifted.x - out.x).toBeCloseTo(2, 9)
    expect(shifted.y - out.y).toBeCloseTo(0, 9)
  })
})

describe('switching the follow target keeps the camera where it was', () => {
  test('the switch frame leaves the camera at its previous position', () => {
    const camera = new Camera()
    camera.setView(400, 300)
    camera.zoom = 100
    camera.x = 7
    camera.y = -3
    const follow = new FollowCentre()
    follow.follow('p1:0', 7, -3, camera, 0)
    const before = { x: camera.x, y: camera.y }
    follow.follow('p1:1', 9.5, 2, camera, 1000, FOLLOW_TRANSFER_MS)
    expect(camera.x).toBeCloseTo(before.x, 9)
    expect(camera.y).toBeCloseTo(before.y, 9)
  })

  test('after the switch the camera eases monotonically to the new target', () => {
    const camera = new Camera()
    camera.setView(400, 300)
    camera.zoom = 100
    camera.x = 0
    camera.y = 0
    const follow = new FollowCentre()
    follow.follow('p1:0', 0, 0, camera, 0)
    follow.follow('p1:1', 4, 0, camera, 100, FOLLOW_TRANSFER_MS)
    let last = camera.x
    for (let t = 116; t <= 100 + FOLLOW_TRANSFER_MS; t += 16) {
      follow.follow('p1:1', 4, 0, camera, t, FOLLOW_TRANSFER_MS)
      expect(camera.x).toBeGreaterThanOrEqual(last - 1e-9)
      last = camera.x
    }
    follow.follow('p1:1', 4, 0, camera, 100 + FOLLOW_TRANSFER_MS, FOLLOW_TRANSFER_MS)
    expect(camera.x).toBeCloseTo(4, 9)
  })
})
