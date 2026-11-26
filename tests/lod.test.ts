import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { CloseRigs, buildCloseScene } from '../src/render/closeScene'
import { Z0 } from '../src/render/closeup'
import { DETAIL_CAP, LOD_TABLES, detailRanks, tierOf, type LodKind } from '../src/render/lod'
import { clampedRadiusPx } from '../src/render/sceneMath'
import { generateSystem, starSystemSeed } from '../src/systems'

const SYS = 21

function sceneAt(zoom: number, view: number) {
  const spec = generateSystem(SYS)
  return buildCloseScene(new CloseRigs(), {
    starId: 1,
    spec,
    starSeed: starSystemSeed(SYS, 1),
    planetIndex: 0,
    moonIndex: -1,
    mass: 12,
    zoom,
    time: 0,
    viewW: view,
    viewH: view,
    slots: { mask: 0, cut: 0, forming: 0 },
  })
}

describe('one level-of-detail table per kind', () => {
  test('every kind goes dot, then disc, then detail as its radius grows, never back', () => {
    const order = { dot: 0, disc: 1, detail: 2 }
    for (const kind of Object.keys(LOD_TABLES) as LodKind[]) {
      let last = 0
      for (let r = 0; r <= 40; r += 0.25) {
        const now = order[tierOf(kind, r)]
        expect(now).toBeGreaterThanOrEqual(last)
        last = now
      }
      expect(tierOf(kind, 0.1)).toBe('dot')
      expect(tierOf(kind, 40)).toBe('detail')
    }
  })

  test('stars, holes and remnants keep their map size up to Z0 and grow on past it, no longer held at the cap', () => {
    for (const [kind, flags] of [[Kind.Star, 0], [Kind.Star, Flag.Giant], [Kind.BlackHole, 0], [Kind.WhiteDwarf, 0], [Kind.NeutronStar, 0]]) {
      const world = 1.5
      const atZ0 = clampedRadiusPx(kind, flags, world * Z0, 0, Z0)
      expect(clampedRadiusPx(kind, flags, (world * Z0) / 2, 0, Z0 / 2)).toBe(atZ0)
      expect(clampedRadiusPx(kind, flags, world * Z0 * 8, 0, Z0 * 8)).toBeCloseTo(atZ0 * 8, 9)
    }
  })
})

describe('the detail cap', () => {
  test('the subject always gets detail, then the biggest nearest, at most the cap', () => {
    const subject = { r: 11, dist: 0, subject: true }
    const others = [30, 25, 20, 15, 12].map((r, k) => ({ r, dist: k * 10, subject: false }))
    const chosen = detailRanks([...others, subject], 240)
    expect(chosen.size).toBe(DETAIL_CAP)
    expect(chosen.has(subject)).toBe(true)
    expect(chosen.has(others[0])).toBe(true)
    expect(chosen.has(others[4])).toBe(false)
  })

  test('deep in a system the neighbours past the detail size are drawn, at most the cap in detail, and the map skips them', () => {
    const scene = sceneAt(Z0 * 12, 100000)!
    const neighbours = scene.actors.filter((a) => a.planetIndex !== 0 && a.moonIndex === null)
    expect(neighbours.length).toBeGreaterThan(0)
    expect(neighbours.length).toBeLessThanOrEqual(DETAIL_CAP - 1)
    expect(scene.actors.filter((a) => a.tier === 'detail').length).toBeLessThanOrEqual(DETAIL_CAP)
    for (const n of neighbours) {
      expect(((scene.drawnPlanets ?? 0) >>> n.planetIndex) & 1).toBe(1)
      expect(n.r).toBeGreaterThanOrEqual(LOD_TABLES.planet.detail)
    }
    expect((scene.drawnPlanets ?? 0) & 1).toBe(1)
  })

  test('under the detail size an actor is a dot or a disc; past it, detail or a disc the cap turned away', () => {
    const scene = sceneAt(Z0 * 12, 100000)!
    for (const a of scene.actors) {
      expect(a.tier).toBe(a.r < LOD_TABLES.planet.detail ? (a.r < LOD_TABLES.planet.disc ? 'dot' : 'disc') : a.tier)
    }
    const flat = scene.actors.filter((a) => a.tier === 'disc' && a.r >= LOD_TABLES.planet.detail)
    expect(scene.actors.filter((a) => a.tier === 'detail').length + flat.length).toBe(scene.actors.filter((a) => a.r >= LOD_TABLES.planet.detail).length)
  })

  test('at Z0 no neighbour is big enough, so the map keeps drawing them all', () => {
    const scene = sceneAt(Z0, 100000)!
    expect(scene.actors.filter((a) => a.planetIndex !== 0 && a.moonIndex === null)).toEqual([])
    expect(scene.drawnPlanets).toBe(1)
  })
})
