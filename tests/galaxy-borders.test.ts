import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { GalaxyBorders } from '../src/render/galaxyBorders'
import { GalaxyFrame, type FrameBodies } from '../src/galaxies/membership'
import { Kind } from '../src/sim/bodies'
import type { Galaxy } from '../src/galaxies/tracker'

const EASE_STEPS = 50
const TIMING_GUARD_MS = 3

function viewOf(points: { x: number; y: number; mass?: number; id: number }[]): FrameBodies {
  return {
    count: points.length,
    kind: Uint8Array.from(points, () => Kind.Star),
    x: Float64Array.from(points, (p) => p.x),
    y: Float64Array.from(points, (p) => p.y),
    id: Uint32Array.from(points, (p) => p.id),
    mass: Float64Array.from(points, (p) => p.mass ?? 1),
  }
}

function galaxyOf(uid: number, ids: readonly number[]): Galaxy {
  return { uid, established: true, members: new Set(ids), count: ids.length } as unknown as Galaxy
}

function blob(cx: number, cy: number, n: number, spread: number, firstId: number): { x: number; y: number; id: number }[] {
  const out: { x: number; y: number; id: number }[] = []
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996
    const r = spread * Math.sqrt((k + 0.5) / n)
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), id: firstId + k })
  }
  return out
}

function settle(
  borders: GalaxyBorders,
  view: FrameBodies,
  galaxies: readonly Galaxy[],
  linkWorld: number,
  highlight: number | null,
): void {
  for (let k = 0; k <= EASE_STEPS; k++) {
    borders.update(view, galaxies, linkWorld, (k * 1000) / EASE_STEPS, highlight)
  }
}

const cornerOf = (camera: Camera, x: number, y: number): [number, number] => [camera.worldToScreenX(x), camera.worldToScreenY(y)]

describe('the unseen outline', () => {
  for (const zoom of [0.6, 2, 6]) {
    test(`a galaxy is found by its outline whether it is lit or not, and only the pointed one is lit, at zoom ${zoom}`, () => {
      const camera = new Camera()
      camera.setView(240, 240)
      camera.zoom = zoom
      const members = blob(0, 0, 24, 8, 1)
      const borders = new GalaxyBorders()
      const galaxy = galaxyOf(1, members.map((m) => m.id))
      settle(borders, viewOf(members), [galaxy], 12, null)
      borders.show(camera, 1)
      expect(borders.edgeOf(1)?.focus).toBe(0)
      expect(borders.galaxyAt(camera, ...cornerOf(camera, 0, 0))).toBe(1)
      settle(borders, viewOf(members), [galaxy], 12, 1)
      borders.show(camera, 1)
      expect(borders.edgeOf(1)?.focus).toBeGreaterThan(0)
      expect(borders.galaxyAt(camera, ...cornerOf(camera, 0, 0))).toBe(1)
    })
  }

  test('a galaxy fully off screen has no contour there, and one fully faded cannot be found', () => {
    const camera = new Camera()
    camera.setView(200, 200)
    camera.zoom = 1
    const far = blob(5000, 5000, 20, 30, 1)
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    settle(borders, viewOf(far), [galaxyOf(1, far.map((m) => m.id))], 10, null)
    borders.show(camera, 1)
    expect(borders.lastStats().map((s) => s.contours)).toEqual([0])

    const near = blob(0, 0, 20, 30, 100)
    settle(borders, viewOf(near), [galaxyOf(2, near.map((m) => m.id))], 10, null)
    borders.show(camera, 0)
    expect(borders.lastStats().length).toBe(0)
    expect(borders.galaxyAt(camera, 100, 100)).toBeNull()
  })
})

describe('membership easing and centre of mass', () => {
  test('a member weight eases in to 1 over about a second and out to nothing after removal', () => {
    const frame = new GalaxyFrame()
    const members = blob(0, 0, 10, 20, 1)
    const view = viewOf(members)
    const galaxy = galaxyOf(7, members.map((m) => m.id))
    frame.update(view, [galaxy], 0)
    const stepMs = 1000 / EASE_STEPS
    for (let k = 1; k <= EASE_STEPS; k++) {
      frame.update(view, [galaxy], k * stepMs)
    }
    expect(frame.anchorOf(7)?.presence ?? 0).toBeGreaterThanOrEqual(0.99)

    for (let k = 1; k <= EASE_STEPS + 2; k++) {
      frame.update(view, [], 1000 + k * stepMs)
    }
    expect(frame.drawn.length).toBe(0)
    expect(frame.anchorOf(7)).toBeUndefined()
  })

  test('the centre of mass is the mass-weighted mean of the interpolated member positions every tick', () => {
    const frame = new GalaxyFrame()
    const members = [
      { x: 0, y: 0, mass: 1, id: 1 },
      { x: 10, y: 0, mass: 3, id: 2 },
      { x: 4, y: 8, mass: 0, id: 3 },
      { x: -6, y: 2, mass: 2, id: 4 },
      { x: 30, y: 30, mass: 5, id: 5 },
    ]
    const galaxy = galaxyOf(9, [1, 2, 3, 4, 5])
    for (let tick = 0; tick < 3; tick++) {
      const moved = members.map((m) => ({ ...m, x: m.x + tick * 1.5, y: m.y - tick * 0.5 }))
      frame.update(viewOf(moved), [galaxy], tick * 16)
      let wsum = 0
      let sx = 0
      let sy = 0
      for (const m of moved) {
        const w = m.mass > 0 ? m.mass : 1
        wsum += w
        sx += w * m.x
        sy += w * m.y
      }
      const anchor = frame.anchorOf(9)
      expect(anchor?.x ?? NaN).toBeCloseTo(sx / wsum, 9)
      expect(anchor?.y ?? NaN).toBeCloseTo(sy / wsum, 9)
    }
  })

  test('a member missing from the frame is skipped', () => {
    const frame = new GalaxyFrame()
    const all = [
      { x: 0, y: 0, mass: 1, id: 1 },
      { x: 10, y: 0, mass: 1, id: 2 },
      { x: 500, y: 500, mass: 1, id: 3 },
    ]
    frame.update(viewOf(all), [galaxyOf(4, [1, 2, 3])], 0)
    frame.update(viewOf(all.slice(0, 2)), [galaxyOf(4, [1, 2, 3])], 16)
    expect(frame.anchorOf(4)?.x ?? NaN).toBeCloseTo(5, 9)
  })
})

describe('connectivity and eligibility', () => {
  test('a group below the galaxy minimum cannot be found', () => {
    const camera = new Camera()
    camera.setView(240, 240)
    camera.zoom = 2
    const members = blob(0, 0, 5, 20, 1)
    const borders = new GalaxyBorders()
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 12, null)
    borders.show(camera, 1)
    expect(borders.galaxyAt(camera, 120, 120)).toBeNull()
  })
})

describe('from afar', () => {
  test('a compact twelve-member group keeps one contour wide enough to point at', () => {
    const camera = new Camera()
    camera.setView(240, 240)
    camera.zoom = 0.5
    const members = blob(0, 0, 12, 10, 1)
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 8, 1)
    borders.show(camera, 1)
    const [stat] = borders.lastStats()
    expect(stat.contours).toBe(1)
    expect(stat.radiusPx).toBeGreaterThanOrEqual(6)
    expect(borders.galaxyAt(camera, 120 + 8, 120)).toBe(1)
  })
})

describe('one contour per galaxy', () => {
  test('a chain drifted to 1.3 linking lengths after a refresh still gives one contour', () => {
    const camera = new Camera()
    camera.setView(400, 200)
    camera.zoom = 1
    const linkWorld = 10
    const members = Array.from({ length: 12 }, (_, k) => ({ x: k * 13 - 70, y: 0, id: k + 1 }))
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], linkWorld, 1)
    borders.show(camera, 1)
    expect(borders.lastStats().map((s) => s.contours)).toEqual([1])
  })

  test('a small far island below the weight threshold is dropped, while its members still count', () => {
    const camera = new Camera()
    camera.setView(600, 400)
    camera.zoom = 1
    const chain = Array.from({ length: 12 }, (_, k) => ({ x: k * 9 - 50, y: 0, id: k + 1 }))
    const island = [
      { x: 250, y: 0, id: 13 },
      { x: 252, y: 0, id: 14 },
    ]
    const members = [...chain, ...island]
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 10, null)
    borders.show(camera, 1)
    const [stat] = borders.lastStats()
    expect(stat.contours).toBe(1)
    expect(stat.mapped).toBe(members.length)
    expect(borders.galaxyAt(camera, 300 + 251, 200)).toBeNull()
  })

  test('a ring of members with an empty centre is one contour with the hole filled', () => {
    const camera = new Camera()
    camera.setView(300, 300)
    camera.zoom = 1
    const members = Array.from({ length: 24 }, (_, k) => ({
      x: 20 * Math.cos((k * 2 * Math.PI) / 24),
      y: 20 * Math.sin((k * 2 * Math.PI) / 24),
      id: k + 1,
    }))
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 10, null)
    borders.show(camera, 1)
    expect(borders.lastStats().map((s) => s.contours)).toEqual([1])
  })
})

describe('timing', () => {
  test('twelve galaxies of about 25 members update and show well inside the guard', () => {
    const camera = new Camera()
    camera.setView(640, 360)
    camera.zoom = 1.5
    const points: { x: number; y: number; mass: number; id: number }[] = []
    const galaxies: Galaxy[] = []
    let id = 1
    for (let g = 0; g < 12; g++) {
      const cx = ((g % 4) - 1.5) * 160
      const cy = (Math.floor(g / 4) - 1) * 120
      const members = blob(cx, cy, 25, 45, id)
      const ids: number[] = []
      for (const m of members) {
        points.push({ ...m, mass: 1 + (m.id % 3) })
        ids.push(m.id)
      }
      galaxies.push(galaxyOf(g + 1, ids))
      id += 25
    }
    const view = viewOf(points)
    const borders = new GalaxyBorders()
    settle(borders, view, galaxies, 10, 1)
    borders.show(camera, 1)
    const frames = 60
    const start = performance.now()
    for (let f = 0; f < frames; f++) {
      borders.update(view, galaxies, 10, (5 + f) * 16, 1)
      borders.show(camera, 1)
    }
    const perFrame = (performance.now() - start) / frames
    expect(perFrame).toBeLessThan(TIMING_GUARD_MS)
  })
})
