import { describe, expect, test } from 'bun:test'
import { civStateOf } from '../../src/features/civs'
import { keptSkyOf } from '../../src/render/menu/keptSky'
import { Kind } from '../../src/sim/bodies'
import { FIXTURE_600, FIXTURE_COARSE, loadRecord, openSave } from '../helpers/civSim'

describe('what the menu keeps of a real save', () => {
  test('every star and all the gas where they are, and a home for each living people', () => {
    const { snapshot, summary } = loadRecord(FIXTURE_COARSE)
    const sky = keptSkyOf(snapshot)
    const { kind, x, y } = snapshot.bodies.arrays
    const placesOf = (...kinds: number[]): number[] => Array.from({ length: snapshot.bodies.count }, (_, i) => i).filter((i) => kinds.includes(kind[i])).flatMap((i) => [x[i], y[i]])
    expect(Array.from(sky.gas)).toEqual(Array.from(Float32Array.from(placesOf(Kind.Dust, Kind.DarkMatter))))
    expect(Array.from(sky.stars)).toEqual(Array.from(Float32Array.from(placesOf(Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole))))
    expect(sky.starInks).toHaveLength(sky.stars.length / 2)
    expect(sky.stars.length / 2).toBeGreaterThanOrEqual(summary.stars)
    const world = civStateOf(openSave(FIXTURE_COARSE).region).world
    expect(sky.homes.length / 2).toBe(world?.live.length ?? 0)
    expect(sky.homes.length).toBeGreaterThan(0)
    expect(sky.homes.every((at) => Number.isFinite(at) && Math.abs(at) <= sky.period)).toBe(true)
  })

  test('a young universe has a box and nobody in it', () => {
    const sky = keptSkyOf(loadRecord(FIXTURE_600).snapshot)
    expect([sky.homes.length, sky.period > 0, sky.stars.length > 0]).toEqual([0, true, true])
  })
})
