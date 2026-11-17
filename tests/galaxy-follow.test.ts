import { describe, expect, test } from 'bun:test'
import { layoutGalaxyLabels, type LabelView } from '../src/galaxies/labels'
import { followHeir } from '../src/galaxies/follow'
import type { Galaxy } from '../src/galaxies/tracker'
import { Camera, FollowCentre, FOLLOW_BLEND_MS } from '../src/render/camera'

function galaxyOf(uid: number, name: string, ids: readonly number[], radius = 40): Galaxy {
  return { uid, name, members: new Set(ids), count: ids.length, radius, cx: 0, cy: 0 } as unknown as Galaxy
}

function range(n: number, start: number): number[] {
  return Array.from({ length: n }, (_, k) => start + k)
}

describe('galaxy follow heir', () => {
  test('a merger hands the follow to the galaxy that absorbed the followed one', () => {
    const followed = new Set(range(10, 1))
    const winner = galaxyOf(7, 'Alpha', [...range(10, 1), ...range(8, 50)])
    const other = galaxyOf(8, 'Beta', range(9, 200))
    expect(followHeir(followed, [other, winner])).toBe(winner)
  })

  test('a galaxy with no majority of the followed members has no heir (dissolved)', () => {
    const followed = new Set(range(10, 1))
    const scattered = galaxyOf(9, 'Gamma', [1, 2, 3, 300, 301, 302, 303, 304, 305])
    expect(followHeir(followed, [scattered])).toBeUndefined()
    expect(followHeir(followed, [])).toBeUndefined()
  })

  test('an empty previous membership has no heir', () => {
    expect(followHeir(new Set<number>(), [galaxyOf(1, 'Delta', range(9, 1))])).toBeUndefined()
  })
})

describe('galaxy follow camera', () => {
  test('switching the followed centre blends from the current camera, so there is no jump', () => {
    const camera = new Camera()
    const centre = new FollowCentre()
    centre.follow('g1', 0, 0, camera, 0)
    centre.follow('g1', 0, 0, camera, 16)
    const before = { x: camera.x, y: camera.y }
    centre.follow('g2', 500, 300, camera, 100)
    expect(camera.x).toBeCloseTo(before.x, 9)
    expect(camera.y).toBeCloseTo(before.y, 9)
    centre.follow('g2', 500, 300, camera, 100 + FOLLOW_BLEND_MS)
    expect(camera.x).toBeCloseTo(500, 9)
    expect(camera.y).toBeCloseTo(300, 9)
  })
})

describe('galaxy follow labels', () => {
  const view: LabelView = {
    zoom: 1,
    viewW: 1000,
    viewH: 1000,
    worldToScreenX: (wx: number) => wx + 500,
    worldToScreenY: (wy: number) => wy + 500,
  }

  test('a zoomed-out followed galaxy keeps its label even below the usual size threshold', () => {
    const small = galaxyOf(3, 'Epsilon', range(10, 1), 1)
    expect(layoutGalaxyLabels([small], view, []).length).toBe(0)
    const kept = layoutGalaxyLabels([small], view, [], undefined, 3)
    expect(kept.map((l) => l.uid)).toEqual([3])
  })
})
