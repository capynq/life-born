import { describe, expect, test } from 'bun:test'
import { BakedTable } from '../src/render/bakedTable'
import { bakeOrbits, ORBITS } from '../src/render/closeHoleOrbit'
import { LENS_RATIO } from '../src/render/holeSky'
import { REMNANT_TABLES } from '../src/render/remnantTables'

function* rows(): Generator<void, number[]> {
  const made: number[] = []
  for (let k = 0; k < 10; k++) {
    made.push(k * k)
    yield
  }
  return made
}

describe('a table baked ahead', () => {
  test('is the same baked in slices, on demand, or on demand half way', () => {
    const [sliced, whole, half] = [new BakedTable(rows), new BakedTable(rows), new BakedTable(rows)]
    let slices = 0
    while (sliced.step()) {
      slices++
    }
    half.step()
    half.step()
    expect(slices).toBe(10)
    expect(sliced.get()).toEqual(whole.get())
    expect(half.get()).toEqual(whole.get())
    expect(whole.step()).toBe(false)
    expect(whole.get()).toBe(whole.get())
  })
})

describe('the photon orbits', () => {
  test('are many slices, the same baked so or finished on demand, and baked before the lens table that reads them', () => {
    const [sliced, whole, half] = [new BakedTable(bakeOrbits), new BakedTable(bakeOrbits), new BakedTable(bakeOrbits)]
    let slices = 0
    while (sliced.step()) {
      slices++
    }
    for (let k = 0; k < 5; k++) {
      half.step()
    }
    expect(half.ready).toBe(false)
    expect(slices).toBeGreaterThan(200)
    for (const other of [sliced, half]) {
      expect(Buffer.compare(Buffer.from(other.get().u.buffer), Buffer.from(whole.get().u.buffer))).toBe(0)
      expect(other.get().phiEnd).toEqual(whole.get().phiEnd)
      expect(other.get().b).toEqual(whole.get().b)
      expect(other.get().edge).toBe(whole.get().edge)
    }
    expect(REMNANT_TABLES.indexOf(ORBITS)).toBeGreaterThanOrEqual(0)
    expect(REMNANT_TABLES.indexOf(ORBITS)).toBeLessThan(REMNANT_TABLES.indexOf(LENS_RATIO))
  })
})
