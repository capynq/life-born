import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { newStation, type StationKept } from '../src/story/station/kept'
import type { Unease } from '../src/story/station/unease/unease'
import { LASTS, QUIET, THING, type Stirs } from '../src/story/station/unease/unease.constants'
import { onFoot, type OnFoot } from './helpers/stationRig'
import { standInPage } from './helpers/storyRig'

const broken = (kind: 'watch' | 'relay', seed: number): StationKept => ({ ...newStation(0, kind), broken: { seed, mended: [], used: [] } })
const uneaseOf = ({ scene: { faults } }: OnFoot): Unease => {
  if (faults === null) {
    throw new Error('whole')
  }
  return faults.unease
}

let away: () => void
beforeAll(() => {
  away = standInPage()
})
afterAll(() => away())

/* He stands in a dead room for a while; what stirred, when it began and when it was over. */
const waits = (f: OnFoot, s: number): { is: Stirs; from: number; to: number }[] => {
  const u = uneaseOf(f)
  const all: { is: Stirs; from: number; to: number }[] = []
  let was: typeof u.now = null
  for (let t = 0; t < s; t += 0.1) {
    f.go(0.1)
    if (u.now !== was && u.now !== null) {
      all.push({ is: u.now.is, from: t, to: t })
    } else if (u.now !== null) {
      all[all.length - 1].to = t
    }
    was = u.now
  }
  return all
}

describe('a dead station is not quite still', () => {
  test('one thing at a time, never the same twice, with long quiet between', () => {
    for (const [kind, x, y] of [['watch', 60, 54], ['relay', 46, 26]] as const) {
      const seen = new Set<Stirs>()
      for (const seed of [3, 4, 5]) {
        const f = onFoot(broken(kind, seed))
        f.scene.walker.put(x, y)
        const all = waits(f, 150)
        expect(all.length).toBeGreaterThan(4)
        expect(all[0].from).toBeGreaterThan(QUIET.first - 1)
        all.forEach((k, n) => {
          seen.add(k.is)
          expect(k.to - k.from).toBeLessThan(LASTS[k.is] + 0.3)
          if (n > 0) {
            expect(k.from - all[n - 1].to).toBeGreaterThan(QUIET.least - 0.5)
            expect(k.is).not.toBe(all[n - 1].is)
          }
        })
      }
      expect(seen.size).toBeGreaterThan(kind === 'watch' ? 3 : 1)
    }
  })

  test('what goes by keeps away from him and from his light, and does him nothing', () => {
    for (const seed of [3, 4, 5, 6]) {
      const f = onFoot(broken('watch', seed))
      const u = uneaseOf(f)
      f.scene.walker.put(60, 54)
      let met = 0
      f.go(200, [], () => {
        const { walker: { body, middle } } = f.scene
        if (u.now?.is === 'thing' && u.seen > 0.3) {
          met++
          expect(Math.hypot(u.now.at.x - middle.x, u.now.at.y - middle.y)).toBeGreaterThan(THING.far * 0.6)
          expect(walkerStill(body)).toBe(true)
        }
        return false
      })
      expect(met).toBeGreaterThan(0)
    }
  })

  test('caught in his light it stands a moment, looks back at him, and is off', () => {
    const f = onFoot(broken('watch', 3))
    const u = uneaseOf(f)
    const { walker } = f.scene
    walker.put(60, 54)
    f.go(200, [], () => u.now?.is === 'thing' && u.now.t > 2)
    const at = u.now?.at ?? { x: 0, y: 0 }
    /* He turns to it in mid air, from a little way off. */
    const side = at.x > 100 ? -1 : 1
    walker.put(at.x + side * 60, at.y + 40)
    const ways: string[] = []
    f.go(6, [], () => {
      walker.left = side > 0
      if (u.now !== null) {
        const is = u.listens ? 'stands' : 'goes'
        if (ways[ways.length - 1] !== is) {
          ways.push(is)
        }
      }
      return u.now === null
    })
    expect(ways.slice(-2)).toEqual(['stands', 'goes'])
    expect(u.now).toBeNull()
  })

  test('it comes to an end with the last room that is mended, and outside there is nothing', () => {
    const f = onFoot(broken('watch', 3))
    f.go(40)
    expect(uneaseOf(f).now).toBeNull()
    for (const k of f.scene.faults?.broken.faults ?? []) {
      f.scene.faults?.mend(k)
    }
    f.scene.walker.put(60, 54)
    expect(waits(f, 60)).toEqual([])
    expect(uneaseOf(f).lamps).toBe(1)
  })
})

const walkerStill = ({ mode, vx }: { mode: string; vx: number }): boolean => mode === 'stand' && Math.abs(vx) < 1
