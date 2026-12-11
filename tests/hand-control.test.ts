import { describe, expect, test } from 'bun:test'
import type { Command } from '../src/engine/commands'
import { HandControl, LANDED_MS, type HandKey } from '../src/app/handControl'
import { handRestored } from '../src/app/handWiring'
import { HandEarn, PAYING_FIRSTS, sparksOf, SPARKS } from '../src/app/handEarn'
import type { HandPreview } from '../src/features/hand/preview'
import { HAND_MISS } from '../src/features/hand/types'
import { HAND_REFUSAL } from '../src/systems/hand'
import type { ToWorker } from '../src/worker/protocol'

/* The page's hand (LB-8 page): the budget is weighted earned minus spent minus the command in flight, floored at 0; each earning key counts once, also across a reload and for an older save's seed; preview replies that are no longer awaited are dropped; a miss shows its reason and asks again at once; Do it asks once more and sends only the outcome on screen. */

type Query = Omit<Extract<ToWorker, { type: 'handPreview' }>, 'type'>

const TARGET = { hostId: 7, sysId: 7, slot: 1 }

function preview(seq: number, power: HandPreview['power'], over: Partial<HandPreview> = {}): HandPreview {
  return { seq, power, refusal: 0, key: [1, 1, -1, 0], cost: 2, before: { cls: 'desert', mode: 0 }, after: { cls: 'ocean', mode: 1 }, comet: power === 'comet' ? { kind: 'water', fallFrom: 0, fallTo: 0 } : null, shield: null, forecast: [0, 0], civ: null, waits: -1, ...over }
}

function header(spent: number, last: [number, number, number]): { hand: Float64Array } {
  return { hand: Float64Array.from([spent, ...last]) }
}

function rig(earned = 10): { c: HandControl; queries: Query[]; commands: Command[]; answer(q: Query, over?: Partial<HandPreview>): void } {
  const queries: Query[] = []
  const commands: Command[] = []
  const c = new HandControl({ client: { command: (cmd) => commands.push(cmd), handPreview: (q) => queries.push(q) }, earned: () => earned })
  return { c, queries, commands, answer: (q, over = {}) => c.receive(preview(q.seq, q.power, over)) }
}

const lastOf = (queries: Query[], power: string): Query => {
  const q = queries.filter((x) => x.power === power).at(-1)
  if (q === undefined) {
    throw new Error(`no ${power} query`)
  }
  return q
}

describe('the hand budget', () => {
  test('weighted earned minus spent minus the command in flight, floored at 0', () => {
    const r = rig(10)
    r.c.setTarget(TARGET)
    r.c.observe(header(3, [0, 0, 0]), 0)
    expect(r.c.budget).toBe(7)
    r.c.press('comet')
    r.answer(lastOf(r.queries, 'comet'))
    expect(r.c.confirm()).toBe(true)
    r.answer(lastOf(r.queries, 'comet'))
    expect(r.commands).toHaveLength(1)
    expect(r.c.budget).toBe(5)
    expect(r.c.stage).toBe('sending')
    const seq = (r.commands[0] as { seq: number }).seq
    r.c.observe(header(5, [seq, 1, 0]), 100)
    expect(r.c.budget).toBe(5)
    expect(r.c.stage).toBe('landed')
    r.c.observe(header(5, [seq, 1, 0]), 100 + LANDED_MS)
    expect(r.c.stage).toBe('closed')
    r.c.observe(header(40, [seq, 1, 0]), 9000)
    expect(r.c.budget).toBe(0)
  })

  test('a power the player cannot afford is refused on the page', () => {
    const r = rig(1)
    r.c.setTarget(TARGET)
    r.c.observe(header(0, [0, 0, 0]), 0)
    r.c.press('comet')
    r.answer(lastOf(r.queries, 'comet'), { cost: 2 })
    expect(r.c.stage).toBe('open')
    expect(r.c.confirm()).toBe(false)
    expect(r.commands).toHaveLength(0)
  })

  test('seq starts above the saved last answer', () => {
    const r = rig()
    r.c.setTarget(TARGET)
    r.c.observe(header(4, [41, 1, 0]), 0)
    expect(Math.min(...r.queries.map((q) => q.seq))).toBe(42)
  })
})

describe('preview round trips', () => {
  test('a reply no longer awaited is dropped: an older seq, another world, an unknown seq', () => {
    const r = rig()
    r.c.setTarget(TARGET)
    r.c.observe(header(0, [0, 0, 0]), 0)
    const idleComet = lastOf(r.queries, 'comet')
    r.answer(idleComet, { cost: 5 })
    expect(r.c.verdictOf('comet')?.cost).toBe(5)
    r.answer(idleComet, { cost: 6 })
    expect(r.c.verdictOf('comet')?.cost).toBe(5)
    r.c.press('comet')
    const first = lastOf(r.queries, 'comet')
    r.c.observe(header(0, [0, 0, 0]), 600)
    const second = lastOf(r.queries, 'comet')
    expect(second.seq).toBeGreaterThan(first.seq)
    r.answer(second, { cost: 3 })
    r.answer(first, { cost: 9 })
    expect(r.c.open?.preview?.cost).toBe(3)
    r.c.receive(preview(999, 'comet', { cost: 8 }))
    expect(r.c.open?.preview?.cost).toBe(3)
    const shieldIdle = lastOf(r.queries, 'shield')
    r.c.setTarget({ hostId: 8, sysId: 8, slot: 0 })
    r.answer(shieldIdle, { cost: 1 })
    expect(r.c.verdictOf('shield')).toBeUndefined()
    expect(r.c.open).toBeNull()
  })

  test('a miss shows its reason and asks a new preview at once', () => {
    const r = rig()
    r.c.setTarget(TARGET)
    r.c.observe(header(0, [0, 0, 0]), 0)
    r.c.press('warmer')
    r.answer(lastOf(r.queries, 'climate'), { comet: null })
    r.c.confirm()
    r.answer(lastOf(r.queries, 'climate'), { comet: null })
    const sent = r.commands[0] as { seq: number; arg: number; expect: number[] }
    expect(sent.arg).toBe(1)
    expect(sent.expect).toEqual([1, 1, -1, 0])
    const before = r.queries.length
    r.c.observe(header(0, [sent.seq, 0, HAND_MISS.changed]), 50)
    expect(r.c.stage).toBe('asking')
    expect(r.c.open?.missed).toBe(HAND_MISS.changed)
    const again = r.queries.slice(before).filter((q) => q.power === 'climate' && q.arg === 1)
    expect(again.length).toBeGreaterThan(0)
    r.answer(again[0], { comet: null, after: { cls: 'temperate', mode: 1 } })
    expect(r.c.stage).toBe('open')
    expect(r.c.open?.preview?.after.cls).toBe('temperate')
    expect(r.c.open?.missed).toBe(HAND_MISS.changed)
  })

  test('Do it sends only the outcome on screen; a changed outcome is shown instead', () => {
    const r = rig()
    r.c.setTarget(TARGET)
    r.c.observe(header(0, [0, 0, 0]), 0)
    r.c.press('shield')
    const shield = { fromBin: 100, untilBin: 200, renew: false, boiling: 1, sterilising: 0, waterAtStake: false }
    r.answer(lastOf(r.queries, 'shield'), { comet: null, cost: 1, shield })
    r.c.confirm()
    r.answer(lastOf(r.queries, 'shield'), { comet: null, cost: 1, shield: { ...shield, boiling: 2 } })
    expect(r.commands).toHaveLength(0)
    expect(r.c.open?.missed).toBe(HAND_MISS.changed)
    expect(r.c.open?.preview?.shield?.boiling).toBe(2)
    r.c.confirm()
    r.answer(lastOf(r.queries, 'shield'), { comet: null, cost: 1, key: [2, 1, -1, 0, 101, 201], shield: { ...shield, boiling: 2, fromBin: 101, untilBin: 201 } })
    expect(r.commands).toHaveLength(1)
    expect((r.commands[0] as { arg: number; expect: number[] }).arg).toBe(101)
    expect((r.commands[0] as { expect: number[] }).expect).toEqual([2, 1, -1, 0, 101, 201])
  })

  test('a refusal on confirm is shown, nothing is sent', () => {
    const r = rig()
    r.c.setTarget(TARGET)
    r.c.observe(header(0, [0, 0, 0]), 0)
    r.c.press('cooler')
    r.answer(lastOf(r.queries, 'climate'), { comet: null })
    r.c.confirm()
    r.answer(lastOf(r.queries, 'climate'), { comet: null, refusal: HAND_REFUSAL.endsLife, cost: 0 })
    expect(r.commands).toHaveLength(0)
    expect(r.c.open?.missed).toBe(HAND_REFUSAL.endsLife)
  })

  test('one command at a time: no press while one is in flight', () => {
    const r = rig()
    r.c.setTarget(TARGET)
    r.c.observe(header(0, [0, 0, 0]), 0)
    r.c.press('comet')
    r.answer(lastOf(r.queries, 'comet'))
    r.c.confirm()
    r.answer(lastOf(r.queries, 'comet'))
    const before = r.queries.length
    for (const key of ['shield', 'warmer'] as HandKey[]) {
      r.c.press(key)
    }
    expect(r.queries.length).toBe(before)
    expect(r.c.stage).toBe('sending')
  })
})

describe('earning sparks', () => {
  test('each key earns once, at the design weights', () => {
    expect(SPARKS).toEqual({ first: 1, life: 1, minds: 2, tp: 1 })
    const e = new HandEarn(undefined, false)
    e.noteFirsts(['firstLife', 'firstLife', 'galaxyUnited'])
    e.noteRise(5, 2, 1, true)
    e.noteRise(5, 2, 3, true)
    e.noteRise(5, 2, 7, true)
    e.noteRise(5, 2, 7, true)
    e.noteTurn(3, 0, true)
    e.noteTurn(3, 0, true)
    e.noteTurn(3, 1, false)
    expect([...e.earned].sort()).toEqual(['first:firstLife', 'first:galaxyUnited', 'life:5.2', 'minds:5.2', 'tp:3.0'])
    expect(e.sparks).toBe(1 + 1 + 1 + 2 + 1)
    expect(e.seeding).toBe(false)
  })

  test('each life and civilisation first pays one spark, once', () => {
    expect(PAYING_FIRSTS).toEqual(['habitableWorld', 'firstLife', 'firstMinds', 'firstStarfarers', 'firstContact', 'firstMegastructure', 'galaxyUnited', 'firstCivLost'])
    for (const pin of PAYING_FIRSTS) {
      const e = new HandEarn(undefined, false)
      e.noteFirsts([pin, pin])
      expect(e.earned).toEqual([`first:${pin}`])
      expect(e.sparks).toBe(1)
    }
  })

  test('a first about anything else pays nothing and is not kept', () => {
    const e = new HandEarn(undefined, false)
    e.noteFirsts(['starBorn', 'supernova', 'eraPeak'])
    expect(e.earned).toEqual([])
    expect(e.sparks).toBe(0)
    expect(e.exportState()).toBeUndefined()
  })

  test('a stored list keeps only the paying firsts, and is not written back without them', () => {
    const stored = { earned: ['first:starBorn', 'first:supernova', 'first:habitableWorld', 'first:eraPeak', 'first:firstGiant', 'first:galaxyUnited', 'life:5.2', 'minds:5.2', 'tp:3.0'] }
    const e = new HandEarn(stored, false)
    expect([...e.earned].sort()).toEqual(['first:galaxyUnited', 'first:habitableWorld', 'life:5.2', 'minds:5.2', 'tp:3.0'])
    expect(e.sparks).toBe(1 + 1 + 1 + 2 + 1)
    expect(e.has('first:starBorn')).toBe(false)
    expect(e.exportState()).toEqual({ earned: [...e.earned] })
    expect(new HandEarn({ earned: ['first:starBorn'] }, false).exportState()).toBeUndefined()
  })

  test('saving earns nothing by itself: a world saved after its first life earns only its minds', () => {
    const e = new HandEarn(undefined, false)
    e.noteRise(9, 0, 1, false)
    e.noteRise(9, 0, 4, true)
    expect(e.earned).toEqual([])
    e.noteRise(9, 0, 7, true)
    expect(e.earned).toEqual(['minds:9.0'])
    expect(e.sparks).toBe(2)
  })

  test('a reload from PageState keeps every key and earns none twice', () => {
    const e = new HandEarn(undefined, false)
    e.noteFirsts(['firstLife'])
    e.noteRise(5, 2, 1, true)
    e.noteRise(5, 2, 7, true)
    const state = e.exportState()
    expect(state).toEqual({ earned: ['first:firstLife', 'life:5.2', 'minds:5.2'] })
    const back = new HandEarn(JSON.parse(JSON.stringify(state)), true)
    expect(back.seeding).toBe(false)
    expect(back.sparks).toBe(4)
    back.noteFirsts(['firstLife'])
    back.noteRise(5, 2, 7, true)
    back.seed([{ sysId: 5, slot: 2, rung: 7 }, { sysId: 6, slot: 0, rung: 2 }], [{ id: 1, tps: [0] }])
    expect(back.sparks).toBe(4)
    expect(new HandEarn(undefined, false).exportState()).toBeUndefined()
  })

  test('an older save is seeded once from its saved worlds and saved civs', () => {
    const e = new HandEarn(undefined, true)
    expect(e.seeding).toBe(true)
    e.seed([{ sysId: 5, slot: 2, rung: 7 }, { sysId: 6, slot: 0, rung: 0 }], [{ id: 1, tps: [0, 2] }])
    e.seed([{ sysId: 5, slot: 2, rung: 7 }], [{ id: 1, tps: [0, 2] }])
    expect(e.sparks).toBe(1 + 2 + 1 + 1)
    e.endSeed()
    e.seed([{ sysId: 8, slot: 1, rung: 1 }], [])
    expect(e.seeding).toBe(false)
    expect(e.has('life:8.1')).toBe(false)
    expect(sparksOf('minds:5.2')).toBe(2)
    expect(sparksOf('other:1')).toBe(0)
  })
})

describe('a command in flight across a save (LB-127)', () => {
  test('its cost is saved, restored off the budget, and cleared by its answer', () => {
    const r = rig(10)
    r.c.setTarget(TARGET)
    r.c.observe(header(3, [0, 0, 0]), 0)
    expect(r.c.pendingState()).toBeNull()
    r.c.press('comet')
    r.answer(lastOf(r.queries, 'comet'))
    r.c.confirm()
    r.answer(lastOf(r.queries, 'comet'))
    const saved = r.c.pendingState()
    expect(saved).toEqual({ seq: (r.commands[0] as { seq: number }).seq, cost: 2, key: 'comet', target: expect.any(String) })
    const back = rig(10)
    back.c.restorePending(saved ?? undefined)
    back.c.observe(header(3, [0, 0, 0]), 0)
    expect(back.c.budget).toBe(5)
    expect(back.c.pendingState()).toEqual(saved)
    back.c.observe(header(5, [saved?.seq ?? 0, 1, 0]), 100)
    expect(back.c.budget).toBe(5)
    expect(back.c.pendingState()).toBeNull()
  })

  test('a later answer clears it too, and new seqs start above it', () => {
    const r = rig(10)
    r.c.restorePending({ seq: 20, cost: 3, key: 'comet', target: 'x' })
    r.c.observe(header(0, [12, 1, 0]), 0)
    expect(r.c.budget).toBe(7)
    r.c.setTarget(TARGET)
    r.c.press('comet')
    expect(r.queries.length).toBe(0)
    r.c.observe(header(0, [21, 0, 0]), 50)
    expect(r.c.pendingState()).toBeNull()
    expect(r.c.budget).toBe(10)
    r.c.press('comet')
    expect(Math.min(...r.queries.map((q) => q.seq))).toBeGreaterThan(20)
  })

  test('an unknown power is not restored', () => {
    const r = rig(10)
    r.c.restorePending({ seq: 4, cost: 3, key: 'nope', target: 'x' })
    expect(r.c.pendingState()).toBeNull()
  })

  test('the saved field is kept only while the sim still holds that command', () => {
    const hand = { earned: ['a'], pending: { seq: 9, cost: 2, key: 'comet', target: 'x' } }
    const queued = { step: 1, command: { type: 'hand', seq: 9 } }
    expect(handRestored({ page: { hand }, snapshot: { pending: [queued] } } as never)).toEqual(hand)
    expect(handRestored({ page: { hand }, snapshot: { pending: [] } } as never)).toEqual({ earned: ['a'] })
    expect(handRestored({ page: {}, snapshot: { pending: [] } } as never)).toBeUndefined()
  })
})
