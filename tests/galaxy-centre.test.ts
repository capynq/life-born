import { describe, expect, test } from 'bun:test'
import { Camera, FollowCentre, FOLLOW_BLEND_MS } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { GalaxyBorders } from '../src/render/galaxyBorders'
import { GalaxyFrame, type FrameBodies } from '../src/galaxies/membership'
import { massWeight } from '../src/galaxies/cluster'
import { Kind } from '../src/sim/bodies'
import type { Galaxy } from '../src/galaxies/tracker'

interface Point {
  x: number
  y: number
  id: number
}

function viewOf(points: readonly Point[]): FrameBodies {
  return {
    count: points.length,
    kind: Uint8Array.from(points, () => Kind.Star),
    x: Float64Array.from(points, (p) => p.x),
    y: Float64Array.from(points, (p) => p.y),
    id: Uint32Array.from(points, (p) => p.id),
    mass: Float64Array.from(points, () => 1),
  }
}

function blob(cx: number, cy: number, n: number, spread: number, firstId: number): Point[] {
  const out: Point[] = []
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996
    const r = spread * Math.sqrt((k + 0.5) / n)
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), id: firstId + k })
  }
  return out
}

function galaxyOf(uid: number, ids: readonly number[], cx: number, cy: number): Galaxy {
  return { uid, name: `G${uid}`, established: true, members: new Set(ids), count: ids.length, radius: 60, cx, cy } as unknown as Galaxy
}

function centroidOf(points: readonly Point[], ids: ReadonlySet<number>, reach: number, anchor: { x: number; y: number }): { x: number; y: number } {
  let sx = 0
  let sy = 0
  let w = 0
  for (const p of points) {
    if (!ids.has(p.id) || Math.hypot(p.x - anchor.x, p.y - anchor.y) > reach) {
      continue
    }
    const m = massWeight(1)
    sx += m * p.x
    sy += m * p.y
    w += m
  }
  return { x: sx / w, y: sy / w }
}

describe('galaxy centre follows the members now', () => {
  test('a drifting galaxy keeps a constant label offset from its member centroid over many frames', () => {
    const points = blob(0, 0, 300, 40, 1)
    const galaxy = galaxyOf(1, points.map((p) => p.id), 0, 0)
    const frame = new GalaxyFrame()
    const offsets: number[] = []
    for (let k = 0; k < 60; k++) {
      const moved = points.map((p) => ({ ...p, x: p.x + 3 * k, y: p.y - 2 * k }))
      frame.update(viewOf(moved), [galaxy], k * 16, 0)
      const anchor = frame.anchorOf(1)
      expect(anchor).toBeDefined()
      const now = centroidOf(moved, galaxy.members, Infinity, { x: 3 * k, y: -2 * k })
      offsets.push(Math.hypot(anchor!.x - now.x, anchor!.y - now.y))
    }
    expect(Math.max(...offsets)).toBeLessThan(1e-9)
  })

  test('a member that died or merged since the last run is skipped', () => {
    const points = blob(0, 0, 40, 10, 1)
    const galaxy = galaxyOf(2, points.map((p) => p.id), 0, 0)
    const frame = new GalaxyFrame()
    frame.update(viewOf(points), [galaxy], 0, 0)
    const full = frame.anchorOf(2)!
    const survivors = points.slice(5)
    frame.update(viewOf(survivors), [galaxy], 16, 0)
    const after = frame.anchorOf(2)!
    const expected = centroidOf(survivors, galaxy.members, Infinity, full)
    expect(Math.hypot(after.x - expected.x, after.y - expected.y)).toBeLessThan(1e-9)
  })

  test('the follow camera centre equals the label anchor world centre', () => {
    const points = blob(500, -200, 120, 30, 1)
    const galaxy = galaxyOf(3, points.map((p) => p.id), 500, -200)
    const frame = new GalaxyFrame()
    const camera = new Camera()
    const centre = new FollowCentre()
    const moved = points.map((p) => ({ ...p, x: p.x + 40, y: p.y + 10 }))
    frame.update(viewOf(moved), [galaxy], 0, 0)
    const anchor = frame.anchorOf(3)!
    centre.follow('g3', anchor.x, anchor.y, camera, 0)
    centre.follow('g3', anchor.x, anchor.y, camera, FOLLOW_BLEND_MS * 2)
    expect(camera.x).toBeCloseTo(anchor.x, 9)
    expect(camera.y).toBeCloseTo(anchor.y, 9)
  })

  test('the outline is translated by the drift since its tracker run, with its shape unchanged', () => {
    const points = blob(0, 0, 200, 40, 1)
    const galaxy = galaxyOf(4, points.map((p) => p.id), 0, 0)
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    const camera = new Camera()
    const fb = new Framebuffer(800, 800)
    let clock = 0
    borders.clockMs = () => (clock += 100)
    for (let k = 0; k <= 30; k++) {
      borders.update(viewOf(points), [galaxy], 10, k * 100, null, 0)
    }
    borders.draw(fb, camera, 1)
    const before = borders.lastStats()[0]
    const dx = 25
    for (let k = 1; k <= 20; k++) {
      const moved = points.map((p) => ({ ...p, x: p.x + (dx * k) / 20 }))
      borders.update(viewOf(moved), [galaxy], 10, (30 + k) * 100, null, 0)
    }
    borders.draw(fb, camera, 1)
    const after = borders.lastStats()[0]
    expect(after.centreXPx - before.centreXPx).toBeCloseTo(dx * camera.zoom, 6)
    expect(after.centreYPx - before.centreYPx).toBeCloseTo(0, 6)
    expect(after.radiusPx).toBeCloseTo(before.radiusPx, 6)
  })

  test('the per-frame centroid for 10 galaxies of 300 members stays under 0.2 ms', () => {
    const galaxies: Galaxy[] = []
    const points: Point[] = []
    for (let g = 0; g < 10; g++) {
      const part = blob(g * 2000, g * 500, 300, 40, g * 1000 + 1)
      points.push(...part)
      galaxies.push(galaxyOf(g + 1, part.map((p) => p.id), g * 2000, g * 500))
    }
    const view = viewOf(points)
    const frame = new GalaxyFrame()
    const probe = frame as unknown as { scan(v: FrameBodies): void; gather(v: FrameBodies, g: Galaxy, period: number): void }
    probe.scan(view)
    for (let k = 0; k < 30; k++) {
      for (const g of galaxies) {
        probe.gather(view, g, 0)
      }
    }
    const runs = 200
    const start = performance.now()
    for (let k = 0; k < runs; k++) {
      for (const g of galaxies) {
        probe.gather(view, g, 0)
      }
    }
    const perFrame = (performance.now() - start) / runs
    expect(perFrame).toBeLessThan(0.2)
  })
})
