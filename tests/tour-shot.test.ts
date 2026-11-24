import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { cutAt, galaxyShot, spreadOf, tourZoom, TOUR_FILL, TOUR_STAR_PX, TOUR_ZOOM_CEIL, TOUR_ZOOM_FLOOR, type ShotFrame, type ShotGalaxy, type ShotView } from '../src/app/tourShot'

const view: ShotView = { viewW: 400, viewH: 200, minZoom: 0.01 }

function ring(id0: number, cx: number, cy: number, radius: number, count: number, starRadius = 2): { id: number; x: number; y: number; r: number }[] {
  return Array.from({ length: count }, (_, k) => {
    const a = (k / count) * Math.PI * 2
    return { id: id0 + k, x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius, r: starRadius }
  })
}

function frameOf(stars: { id: number; x: number; y: number; r: number }[], period = 0): ShotFrame {
  return { count: stars.length, kind: stars.map(() => Kind.Star), id: stars.map((s) => s.id), x: stars.map((s) => s.x), y: stars.map((s) => s.y), radius: stars.map((s) => s.r), period }
}

describe('the tour zoom of a galaxy stop', () => {
  test('a wide galaxy is framed so its stars fill about a quarter of the short view side', () => {
    const f = frameOf(ring(1, 0, 0, 100, 50))
    const spread = spreadOf(f, new Set(f.id as number[]), 0, 0)
    expect(spread.stars).toBe(50)
    const zoom = tourZoom(spread, [], view)
    expect(zoom).toBeCloseTo((TOUR_FILL * 200) / spread.reach, 6)
  })

  test('a galaxy with its stars strewn very wide is not framed wider than the floor', () => {
    const f = frameOf(ring(1, 0, 0, 5000, 30))
    const spread = spreadOf(f, new Set(f.id as number[]), 0, 0)
    expect(tourZoom(spread, [], view)).toBe(TOUR_ZOOM_FLOOR)
  })

  test('a small galaxy is not blown up past the drawn star size', () => {
    const f = frameOf(ring(1, 0, 0, 6, 20, 5))
    const spread = spreadOf(f, new Set(f.id as number[]), 0, 0)
    const zoom = tourZoom(spread, [], view)
    expect(zoom).toBeCloseTo(TOUR_STAR_PX / 5, 6)
    expect(zoom * 5).toBeLessThanOrEqual(TOUR_STAR_PX + 1e-9)
  })

  test('the zoom never passes the ceiling, whatever the star size', () => {
    const f = frameOf(ring(1, 0, 0, 1, 20, 0.01))
    const spread = spreadOf(f, new Set(f.id as number[]), 0, 0)
    expect(tourZoom(spread, [], view)).toBeLessThanOrEqual(TOUR_ZOOM_CEIL)
  })

  test('a neighbour is cut when it crosses the view edge and whole when it fits or lies outside', () => {
    expect(cutAt({ dx: 200, dy: 0, reach: 50 }, 1, view)).toBe(true)
    expect(cutAt({ dx: 100, dy: 0, reach: 50 }, 1, view)).toBe(false)
    expect(cutAt({ dx: 400, dy: 0, reach: 50 }, 1, view)).toBe(false)
  })

  test('a bigger neighbour cut by the edge makes the zoom step away until it is whole or gone', () => {
    const f = frameOf(ring(1, 0, 0, 100, 30))
    const spread = spreadOf(f, new Set(f.id as number[]), 0, 0)
    const alone = tourZoom(spread, [], view)
    const neighbour = { dx: 1 / alone * 0 + view.viewW / 2 / alone, dy: 0, reach: 60 }
    expect(cutAt(neighbour, alone, view)).toBe(true)
    const zoom = tourZoom(spread, [neighbour], view)
    expect(zoom).not.toBe(alone)
    expect(cutAt(neighbour, zoom, view)).toBe(false)
  })

  test('galaxyShot measures the target and its bigger neighbours, across the periodic box', () => {
    const own = ring(1, 990, 0, 8, 14)
    const other = ring(100, 140, 0, 30, 40)
    const f = frameOf([...own, ...other], 1000)
    const galaxies: ShotGalaxy[] = [
      { uid: 1, stars: 14, cx: 990, cy: 0, members: new Set(own.map((s) => s.id)) },
      { uid: 2, stars: 40, cx: 140, cy: 0, members: new Set(other.map((s) => s.id)) },
    ]
    const shot = galaxyShot(f, galaxies, 1, () => undefined, view)
    const bare = galaxyShot(f, galaxies.slice(0, 1), 1, () => undefined, view)
    expect(shot).toBeDefined()
    expect(bare).toBeDefined()
    expect(shot?.zoom).toBeGreaterThan(0)
  })

  test('a compact galaxy the star cap cannot enlarge is thin, a spread one is not', () => {
    const compact = frameOf(ring(1, 0, 0, 3, 20, 5))
    const wide = frameOf(ring(1, 0, 0, 120, 40, 2))
    const mine = (f: ShotFrame): ShotGalaxy[] => [{ uid: 1, stars: 20, cx: 0, cy: 0, members: new Set(f.id as number[]) }]
    expect(galaxyShot(compact, mine(compact), 1, () => undefined, view)?.thin).toBe(true)
    expect(galaxyShot(wide, mine(wide), 1, () => undefined, view)?.thin).toBe(false)
  })

  test('no frame or no stars gives no zoom', () => {
    expect(galaxyShot(null, [], 1, () => undefined, view)).toBeUndefined()
    const f = frameOf([{ id: 9, x: 0, y: 0, r: 1 }])
    expect(galaxyShot(f, [{ uid: 1, stars: 5, cx: 0, cy: 0, members: new Set([77]) }], 1, () => undefined, view)).toBeUndefined()
  })
})
