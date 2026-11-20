import { describe, expect, test } from 'bun:test'
import { AttachCarry, Camera, FollowCentre, ViewGlide } from '../src/render/camera'

/* Owner report b1: deep in a system at x64 the star moves ~190 world/s; pressing N while following a planet sent the
   focus ~50,000 CSS px off-screen and back. These replay that motion against the camera parts the tick composes. */
const SPEED = 190
const DEEP = 625
const FRAME_ZOOM = 431
const DT = 16
const star = (t: number) => ({ x: -1893 - SPEED * (t / 1000), y: -3104 - 0.75 * SPEED * (t / 1000) })
const planet = (t: number) => {
  const s = star(t)
  return { x: s.x + 0.3, y: s.y - 0.2 }
}

function deepCamera(): Camera {
  const camera = new Camera()
  camera.setView(427, 267)
  camera.maxZoom = 25000
  const p = planet(0)
  camera.x = p.x
  camera.y = p.y
  camera.zoom = DEEP
  return camera
}

const offPx = (camera: Camera, p: { x: number; y: number }) => Math.hypot((p.x - camera.x) * camera.zoom, (p.y - camera.y) * camera.zoom)
const sibling = (t: number) => {
  const s = star(t)
  return { x: s.x + 0.38, y: s.y - 0.12 }
}

/* The tick steps the view first and places the camera after, so on the tick where the target changes the camera still
   holds last tick's pose. Replays that order: the system must not lurch on screen when a follow or a flight starts. */
function switchLurch(carryOn: boolean, mode: 'blend' | 'flight'): number {
  const camera = deepCamera()
  const follow = new FollowCentre()
  const glide = new ViewGlide()
  const carry = new AttachCarry()
  const env = { period: 0, viewMin: 267, minZoom: camera.minZoom }
  const SWITCH = 400
  follow.adopt('p1:2')
  let key = 'p1:2'
  let ride = planet
  let lastScreen: { x: number; y: number } | null = null
  let worst = 0
  for (let t = DT; t <= 2400; t += DT) {
    if (carryOn) {
      carry.carry(camera, key, ride(t), 0)
    }
    if (t === SWITCH) {
      if (mode === 'flight') {
        glide.start(camera.pose(), t, planet(t))
      } else {
        key = 'p1:3'
        ride = sibling
      }
    }
    if (glide.active) {
      const pose = glide.step(t, { x: sibling(t).x, y: sibling(t).y, zoom: DEEP }, env, planet(t))
      if (pose) {
        camera.setPose(pose)
      }
      if (!glide.active) {
        key = 'p1:3'
        ride = sibling
        follow.adopt(key)
      }
    } else {
      const p = ride(t)
      follow.follow(key, p.x, p.y, camera, t, 1200)
    }
    carry.mark(key, ride(t))
    const s = star(t)
    const screen = { x: (s.x - camera.x) * camera.zoom, y: (s.y - camera.y) * camera.zoom }
    if (lastScreen !== null) {
      worst = Math.max(worst, Math.hypot(screen.x - lastScreen.x, screen.y - lastScreen.y))
    }
    lastScreen = screen
  }
  return worst
}

describe('focus excursion while the system moves fast', () => {
  test('a glide from a followed planet toward its moving star never pushes either farther off than at the press', () => {
    const camera = deepCamera()
    const glide = new ViewGlide()
    const env = { period: 0, viewMin: 267, minZoom: camera.minZoom }
    const atPress = Math.max(offPx(camera, planet(0)), offPx(camera, star(0)))
    glide.start(camera.pose(), 0, planet(0))
    let worst = 0
    for (let t = DT; glide.active && t < 6000; t += DT) {
      const s = star(t)
      const pose = glide.step(t, { x: s.x, y: s.y, zoom: FRAME_ZOOM }, env, planet(t))
      if (pose) {
        camera.setPose(pose)
      }
      worst = Math.max(worst, offPx(camera, planet(t)), offPx(camera, star(t)))
    }
    expect(atPress).toBeLessThan(267)
    expect(worst).toBeLessThanOrEqual(atPress + 1)
  })

  test('a follow that re-engages on a moving target never drops behind it', () => {
    const camera = deepCamera()
    const follow = new FollowCentre()
    follow.release()
    let worst = 0
    for (let t = 0; t <= 1200; t += DT) {
      const p = planet(t)
      follow.follow('p1:3', p.x, p.y, camera, t)
      worst = Math.max(worst, offPx(camera, p))
    }
    expect(worst).toBeLessThan(1)
  })

  test('composed as the tick does: glide, settle, re-engaged follow; the planet stays on screen throughout', () => {
    const camera = deepCamera()
    const glide = new ViewGlide()
    const follow = new FollowCentre()
    const env = { period: 0, viewMin: 267, minZoom: camera.minZoom }
    glide.start(camera.pose(), 0, planet(0))
    follow.release()
    let worst = 0
    let t = 0
    while (t < 8000) {
      t += DT
      const p = planet(t)
      if (glide.active) {
        const pose = glide.step(t, { x: p.x, y: p.y, zoom: FRAME_ZOOM }, env, p)
        if (pose) {
          camera.setPose(pose)
        }
        if (!glide.active) {
          follow.adopt('p1:3')
        }
      } else {
        follow.follow('p1:3', p.x, p.y, camera, t)
      }
      worst = Math.max(worst, offPx(camera, p))
    }
    expect(worst).toBeLessThan(267 / 2)
    expect(offPx(camera, planet(t))).toBeLessThan(0.5)
  })

  test('switching to a sibling with last tick\'s camera does not lurch the system: follow blend', () => {
    expect(switchLurch(false, 'blend')).toBeGreaterThan(1000)
    expect(switchLurch(true, 'blend')).toBeLessThan(10)
  })

  test('switching to a sibling with last tick\'s camera does not lurch the system: flight', () => {
    expect(switchLurch(false, 'flight')).toBeGreaterThan(1000)
    expect(switchLurch(true, 'flight')).toBeLessThan(10)
  })
})
