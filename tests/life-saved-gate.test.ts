import { expect, test } from 'bun:test'
import { LifeBook } from '../src/app/lifeBook'
import { LifeWatch } from '../src/app/lifeWatch'
import { SavedBook } from '../src/app/savedBodies'
import { SavedWorlds, SAVED_WORLD_CHECK_MS, SAVED_WORLD_HOLD_MS } from '../src/app/savedWorlds'
import { Kind } from '../src/sim/bodies'

const FRAME = { count: 1, id: [7], kind: [Kind.Star], sysId: [70], x: [1], y: [2], time: 500, epochTime: 400, lifeRows: new Float64Array(0) } as any
const PLANET = { name: 'Aurelia 2', moons: [] } as any
const MILD = { aAU: 1, tempK: 288, cls: 'temperate', inHabitableZone: true }
const HOT = { aAU: 0.8, tempK: 330, cls: 'desert', inHabitableZone: false }

function rig() {
  const toasts: string[] = []
  const book = new SavedBook(() => [])
  book.importState([{ kind: 'planet', id: 70, planet: 2 }])
  const watch = new LifeWatch({
    book: new LifeBook(),
    log: { hasPinned: () => true, push: () => ({}) },
    toasts: { push: (m: any[]) => toasts.push(...m.map((x) => x.text)) },
    world: { planetName: () => 'Aurelia 2' },
    saved: book,
  })
  const live = { state: MILD as any }
  const worlds = new SavedWorlds({
    book,
    lookup: { slotAt: () => ({ state: 'present', planet: PLANET }), worldStateOf: () => live.state, hostLightOf: () => ({ hzInnerAU: 0.9, hzOuterAU: 1.4 }) } as any,
    log: { push: () => {} },
    toasts: { push: (m: any[]) => toasts.push(...m.map((x) => x.text)) },
    lifeTold: (s, p, n) => watch.toldRecently(s, p, n),
  })
  return { watch, worlds, live, toasts }
}
const ev = (type: string, from: number, to: number) => ({ type, time: 1000, sysId: 70, hostId: 7, index: 2, from, to, mode: 1, cause: 1, x: 3, y: 4 }) as any

test('a life event that comes after the zone-exit hold (a read stride of 12 game-s against a 3 s hold) still tells the world once', () => {
  const { watch, worlds, live, toasts } = rig()
  watch.observe(FRAME, 0)
  for (let t = 0; t <= 2000; t += SAVED_WORLD_CHECK_MS) worlds.observe(FRAME, t)
  live.state = HOT
  for (let t = 2000; t <= 2000 + SAVED_WORLD_HOLD_MS + 1000; t += SAVED_WORLD_CHECK_MS) worlds.observe(FRAME, t)
  watch.noteEvent(ev('lifeFell', 7, 0), 9000)
  expect(toasts.length).toBe(1)
})
