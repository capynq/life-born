import { describe, expect, test } from 'bun:test'
import { SavedBook } from '../src/app/savedBodies'
import { SAVED_WORLD_CHECK_MS, SAVED_WORLD_GAP_MS, SAVED_WORLD_HOLD_MS, SAVED_WORLD_LIFE_WAIT_MS, SavedWorlds } from '../src/app/savedWorlds'
import { Kind } from '../src/sim/bodies'
import type { PlanetSpec, PlanetState } from '../src/systems/types'
import type { FeedDraft } from '../src/ui/feedTypes'
import type { Message } from '../src/ui/messages'
import type { FrameData } from '../src/worker/protocol'

const FRAME = { count: 1, id: [7], kind: [Kind.Star], sysId: [7], x: [1], y: [2], time: 500 } as unknown as FrameData
const PLANET = { name: 'Aurelia f', moons: [{ name: 'Io' }] } as unknown as PlanetSpec
const MILD: PlanetState = { aAU: 1, tempK: 288, cls: 'temperate', inHabitableZone: true }
const HOT: PlanetState = { aAU: 0.8, tempK: 330, cls: 'desert', inHabitableZone: false }
const STEP = SAVED_WORLD_CHECK_MS

function rig(restored?: string[], lifeTold?: () => boolean, hasLife?: () => boolean) {
  const toasts: Message[] = []
  const rows: FeedDraft[] = []
  const book = new SavedBook(() => [])
  book.importState([{ kind: 'planet', id: 7, planet: 1 }])
  const live = { state: MILD, calls: 0 }
  const worlds = new SavedWorlds({
    book,
    lookup: {
      slotAt: () => ({ state: 'present', planet: PLANET }),
      worldStateOf: () => {
        live.calls++
        return live.state
      },
      hostLightOf: () => ({ hzInnerAU: 0.9, hzOuterAU: 1.4 }) as never,
    },
    log: { push: (draft) => rows.push(draft) },
    toasts: { push: (messages) => toasts.push(...messages) },
    restored,
    ...(lifeTold === undefined ? {} : { lifeTold }),
    ...(hasLife === undefined ? {} : { hasLife }),
  })
  const run = (from: number, to: number): void => {
    for (let at = from; at <= to; at += STEP) {
      worlds.observe(FRAME, at)
    }
  }
  return { worlds, toasts, rows, live, run }
}

describe('saved worlds that leave the habitable zone', () => {
  test('a change that holds is told once, as a toast and one Story row', () => {
    const { toasts, rows, live, run } = rig()
    run(0, 2000)
    live.state = HOT
    run(2000 + STEP, 2000 + SAVED_WORLD_HOLD_MS + 2000)
    run(20000, 40000)
    expect(toasts.map((t) => t.text)).toEqual(['Aurelia f left the habitable zone · its star brightened'])
    expect(rows.map((r) => [r.text, r.tier, r.subject.planetIndex])).toEqual([['Aurelia f left the habitable zone · its star brightened', 'notable', 1]])
  })

  test('a world whose life was just told to end gets no second toast for leaving the zone', () => {
    const { toasts, rows, live, run } = rig(undefined, () => true)
    run(0, 2000)
    live.state = HOT
    run(2000 + STEP, 2000 + SAVED_WORLD_HOLD_MS + 2000)
    expect(toasts).toEqual([])
    expect(rows).toEqual([])
  })

  test('a world with life holds its zone toast for the sim answer: a life that ends later drops it', () => {
    const state = { told: false }
    const { toasts, rows, live, run } = rig(undefined, () => state.told)
    run(0, 2000)
    live.state = HOT
    run(2000 + STEP, 2000 + SAVED_WORLD_HOLD_MS + 2000)
    expect(toasts).toEqual([])
    state.told = true
    run(2000 + SAVED_WORLD_HOLD_MS + 2000, 2000 + SAVED_WORLD_HOLD_MS + SAVED_WORLD_LIFE_WAIT_MS + 5000)
    expect(toasts).toEqual([])
    expect(rows).toEqual([])
  })

  test('with no life event inside the wait, the held zone toast is told once', () => {
    const { toasts, rows, live, run } = rig(undefined, () => false)
    run(0, 2000)
    live.state = HOT
    run(2000 + STEP, 2000 + SAVED_WORLD_HOLD_MS + SAVED_WORLD_LIFE_WAIT_MS - 1000)
    expect(toasts).toEqual([])
    run(2000 + SAVED_WORLD_HOLD_MS + SAVED_WORLD_LIFE_WAIT_MS - 1000, 2000 + SAVED_WORLD_HOLD_MS + SAVED_WORLD_LIFE_WAIT_MS + 2000)
    expect(toasts.map((t) => t.text)).toEqual(['Aurelia f left the habitable zone · its star brightened'])
    expect(rows).toHaveLength(1)
  })

  test('a world without life is told at once, whatever the life watch says', () => {
    const { toasts, live, run } = rig(undefined, () => false, () => false)
    run(0, 2000)
    live.state = HOT
    run(2000 + STEP, 2000 + SAVED_WORLD_HOLD_MS + 1000)
    expect(toasts.map((t) => t.text)).toEqual(['Aurelia f left the habitable zone · its star brightened'])
  })

  test('coming back into the zone is told even when the life on it was just told to end', () => {
    const { toasts, live, run } = rig(undefined, () => true)
    run(0, 2000)
    live.state = HOT
    run(2000 + STEP, 2000 + SAVED_WORLD_HOLD_MS + 1000)
    expect(toasts).toEqual([])
    live.state = MILD
    const back = 2000 + SAVED_WORLD_GAP_MS + SAVED_WORLD_HOLD_MS
    run(back, back + SAVED_WORLD_HOLD_MS + 1000)
    expect(toasts.map((t) => t.text)).toEqual(['Aurelia f is back in the habitable zone'])
  })

  test('a flicker shorter than the hold is not told', () => {
    const { toasts, live, run } = rig()
    run(0, 2000)
    live.state = HOT
    run(2000 + STEP, 2000 + SAVED_WORLD_HOLD_MS / 2)
    live.state = MILD
    run(2000 + SAVED_WORLD_HOLD_MS, 30000)
    expect(toasts).toEqual([])
  })

  test('coming back is told after its own hold, and not again inside the gap', () => {
    const { toasts, live, run } = rig()
    run(0, 1000)
    live.state = HOT
    run(1000 + STEP, 15000)
    live.state = MILD
    run(15000 + STEP, 15000 + SAVED_WORLD_HOLD_MS + 1000)
    expect(toasts.length).toBe(1)
    run(15000 + SAVED_WORLD_HOLD_MS + 1000, 1000 + SAVED_WORLD_GAP_MS + SAVED_WORLD_HOLD_MS + 2000)
    expect(toasts.map((t) => t.text)).toEqual(['Aurelia f left the habitable zone · its star brightened', 'Aurelia f is back in the habitable zone'])
  })

  test('a reload does not tell a world that was already outside, and keeps its key', () => {
    const { worlds, toasts, live, run } = rig(['p7.1'])
    live.state = HOT
    run(0, 60000)
    expect(toasts).toEqual([])
    expect(worlds.exportState()).toEqual(['p7.1'])
  })

  test('a world first seen outside with nothing saved is not told either, and is recorded as outside', () => {
    const { worlds, toasts, live, run } = rig()
    live.state = HOT
    run(0, 60000)
    expect(toasts).toEqual([])
    expect(worlds.exportState()).toEqual(['p7.1'])
  })

  test('checks are throttled to a few a second', () => {
    const { live, worlds } = rig()
    for (let at = 0; at < 1000; at += 16) {
      worlds.observe(FRAME, at)
    }
    expect(live.calls).toBeLessThanOrEqual(4)
  })

  test('a saved moon follows the zone of its planet', () => {
    const toasts: Message[] = []
    const book = new SavedBook(() => [])
    book.importState([{ kind: 'moon', id: 7, planet: 1, moon: 0 }])
    const live = { state: MILD }
    const worlds = new SavedWorlds({
      book,
      lookup: { slotAt: () => ({ state: 'present', planet: PLANET }), worldStateOf: () => live.state, hostLightOf: () => ({ hzInnerAU: 0.9, hzOuterAU: 1.4 }) as never },
      log: { push: () => undefined },
      toasts: { push: (messages) => toasts.push(...messages) },
    })
    for (let at = 0; at <= 1000; at += STEP) worlds.observe(FRAME, at)
    live.state = HOT
    for (let at = 1000; at <= 12000; at += STEP) worlds.observe(FRAME, at)
    expect(toasts.map((t) => t.text)).toEqual(['Io left the habitable zone · its star brightened'])
  })
})
