import { describe, expect, test } from 'bun:test'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { METAL_RICH_Z } from '../src/systems/metallicity'
import { Models, type Model } from '../src/story/scan/holo/models'
import { pick, type Look, type Sight } from '../src/story/scan/pick'
import { stuffsOf } from '../src/story/scan/stuffs'

const sight = (id: string, x: number, y: number, extra: Partial<Sight> = {}): Sight => ({ id, x, y, rx: 6, ry: 5, model: 'stone', seed: 0, c: [255, 255, 255], word: id, ...extra })
const look = (extra: Partial<Look> = {}): Look => ({ x: 0, y: 0, dir: 0, aim: null, reach: 120, ...extra })

describe('the one thing the glass takes', () => {
  const near = sight('near', 30, 0)
  const far = sight('far', 80, 2)
  const behind = sight('behind', -20, 0)

  test('the nearest in the way he looks, never what is behind him', () => {
    expect(pick(look(), [far, behind, near], '')?.id).toBe('near')
    expect(pick(look({ dir: Math.PI }), [far, behind, near], '')?.id).toBe('behind')
    expect(pick(look({ dir: Math.PI / 2 }), [far, behind, near], '')).toBeNull()
  })

  test('with the mouse what lies under the pointer, though something else is nearer', () => {
    expect(pick(look({ aim: { x: 79, y: 3 } }), [near, far], '')?.id).toBe('far')
    expect(pick(look({ aim: { x: 50, y: 0 } }), [near, far], '')?.id).toBe('near')
  })

  test('never what only lies on the way to the pointer', () => {
    const over = sight('over', 6, -20)
    expect(pick(look({ aim: { x: 40, y: -140 } }), [over, near, far], '')).toBeNull()
    expect(pick(look({ aim: { x: 200, y: 0 } }), [over, near, far], '')).toBeNull()
    expect(pick(look({ aim: { x: 56, y: -4 } }), [over, near, far], '')).toBeNull()
  })

  test('water only where nothing stands in it', () => {
    const water = sight('water', 30, 0, { rx: 13, ry: 9, wide: true })
    expect(pick(look({ aim: { x: 30, y: 0 } }), [water, near], '')?.id).toBe('near')
    expect(pick(look({ aim: { x: 30, y: 0 } }), [water], '')?.id).toBe('water')
  })

  test('it stays with what it has while two are alike', () => {
    const a = sight('a', 40, 10)
    const b = sight('b', 40, -10)
    expect(pick(look(), [a, b], 'a')?.id).toBe('a')
    expect(pick(look(), [a, b], 'b')?.id).toBe('b')
  })
})

test('stones are made of what the star and the weather gave', () => {
  const at = (metals: number, tempK: number, dry: boolean, airless = false) => stuffsOf({ look: { ...NEUTRAL_LOOK, metals }, tempK }, { dry, airless, molten: false })
  expect(at(0.00001, 300, true, true)).toEqual(['silicon', 'magnesium'])
  expect(at(METAL_RICH_Z, 300, true, true)).toContain('copper')
  expect(at(METAL_RICH_Z, 300, false)).toContain('calcium')
  expect(at(METAL_RICH_Z, 120, true, true)).toContain('ice')
})

test('every drawing of light has lines, and keeps within its size', () => {
  const models = new Models()
  for (const m of ['stone', 'plate', 'drop', 'sprout', 'nose', 'nozzle', 'dome', 'pod', 'leg', 'ship', 'globe', 'bands', 'star'] satisfies Model[]) {
    const all = models.of(m, 3)
    expect(all.length).toBeGreaterThan(3)
    expect(Math.max(...all.flatMap((l) => l.p.flat()).map(Math.abs))).toBeLessThan(1.35)
    expect(models.of(m, 3)).toBe(all)
  }
})
