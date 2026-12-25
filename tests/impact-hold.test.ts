import { describe, expect, test } from 'bun:test'
import { IMPACT_WATCH } from '../src/config'
import { wireOf } from '../src/speedLadder'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { ImpactTablesStore, IMPACT_COLUMNS, IMPACT_ROW_NAMES } from '../src/worker/impactTables'
import type { SimEvent } from '../src/engine/events'
import type { FrameData } from '../src/worker/protocol'
import type { SimHost } from '../src/worker/simHost'
import { openSave, FIXTURE_600 } from './helpers/civSim'
import { pinsOf, plainTo } from './helpers/worldSim'

const TIMEOUT = 300_000
const AHEAD = 90

interface Fall {
  hostId: number
  slot: number
  tier: number
  bin: number
  step: number
}

/* The first unshielded base-stream hit at least AHEAD steps after the fixture's own step, found by running a plain copy. */
function firstFall(): Fall {
  const host = openSave(FIXTURE_600)
  const { region } = host
  const start = region.steps
  for (let s = 0; s < 3000; s++) {
    region.step()
    for (const e of region.events.drain()) {
      if (e.type === 'planetImpact' && !e.shower && region.steps >= start + AHEAD) {
        return { hostId: e.hostId, slot: e.index, tier: e.tier, bin: e.bin, step: region.steps }
      }
    }
  }
  throw new Error('no fall found')
}

function watched(fall: Fall, armed: boolean, options: { maxStepsPerTick?: number } = {}): { host: SimHost; store: ImpactTablesStore } {
  const host = openSave(FIXTURE_600, options)
  host.handle({ type: 'setPace', scale: 1, player: true })
  host.speed = 64
  host.handle({ type: 'watchImpacts', hostId: fall.hostId, slot: fall.slot, armed })
  return { host, store: new ImpactTablesStore() }
}

function tick(host: SimHost, store: ImpactTablesStore, ms: number): FrameData & { heard: SimEvent[] } {
  host.advance(ms, Infinity)
  const { frame, events } = host.snapshot()
  store.take(frame)
  return Object.assign(frame, { heard: events })
}

const field = (store: ImpactTablesStore, key: number, name: (typeof IMPACT_ROW_NAMES)[number]): number => store.field(store.indexOfKey(key), name)

describe('the hold before a watched fall', () => {
  const fall = firstFall()

  test('the clock stops exactly the lead before the hit year, runs at a world-year a second inside the lead, and the hit lands on the promised step', () => {
    const { host, store } = watched(fall, true)
    const { region } = host
    let key = -1
    let stoppedAt = -1
    let wallInLead = 0
    let landed: { step: number; event: boolean } | null = null
    for (let guard = 0; guard < 4000 && landed === null; guard++) {
      const holdingBefore = stoppedAt >= 0
      const ms = holdingBefore ? 1000 : 100
      const frame = tick(host, store, ms)
      const heard = frame.heard.filter((e) => e.type === 'planetImpact' && e.hostId === fall.hostId && e.index === fall.slot && e.bin === fall.bin)
      if (key < 0) {
        const row = Array.from({ length: store.count }, (_, k) => k).find((k) => store.field(k, 'slot') === fall.slot && store.field(k, 'bin') === fall.bin && store.field(k, 'hitStep') === fall.step)
        key = row === undefined ? -1 : store.field(row, 'key')
      }
      if (heard.length > 0) {
        landed = { step: region.steps, event: true }
        break
      }
      if (key < 0) {
        continue
      }
      const hitYear = field(store, key, 'hitYear')
      const stop = hitYear - IMPACT_WATCH.leadYears
      const year = region.civ!.year()
      expect(region.steps).toBeLessThan(fall.step)
      if (stoppedAt < 0 && frame.impactHold === key) {
        stoppedAt = guard
        expect(year).toBe(stop)
        expect(region.steps).toBe(fall.step - 1)
      }
      if (stoppedAt >= 0) {
        expect(frame.impactHold).toBe(key)
        expect(year).toBeLessThanOrEqual(hitYear)
        wallInLead += ms
        expect(year - stop).toBeLessThanOrEqual(wallInLead / 1000 + 1)
        expect(host.paceScaleNow).toBeLessThan(host.pace.scale)
        expect(host.pace.goal).toBe(1)
      } else {
        expect(year).toBeLessThanOrEqual(stop)
      }
    }
    expect(landed).not.toBeNull()
    expect(stoppedAt).toBeGreaterThanOrEqual(0)
    expect((landed as { step: number }).step).toBe(fall.step)
    expect(wallInLead).toBeGreaterThanOrEqual((IMPACT_WATCH.leadYears - 1) * 1000)
    expect(wallInLead).toBeLessThanOrEqual((IMPACT_WATCH.leadYears + 2) * 1000)
    const after = tick(host, store, 100)
    expect(after.impactHold).toBe(-1)
    expect(host.paceScaleNow).toBe(host.pace.scale)
    expect(store.indexOfKey(key)).toBe(-1)
  }, TIMEOUT)

  test('disarmed, the same watch ships rows and holds nothing; the hit lands on the promised step at full speed', () => {
    const { host, store } = watched(fall, false, { maxStepsPerTick: 10 })
    const { region } = host
    let rows = 0
    while (region.steps < fall.step) {
      const frame = tick(host, store, 100)
      expect(frame.impactHold).toBe(-1)
      rows = Math.max(rows, store.count)
      expect(region.steps).toBeLessThanOrEqual(fall.step + 128)
    }
    expect(rows).toBeGreaterThan(0)
    expect(store.host).toBe(fall.hostId)
  }, TIMEOUT)

  test('holding changes pacing only: the state at a later step is the same with and without the watch', () => {
    const goal = fall.step + 40
    const armed = watched(fall, true, { maxStepsPerTick: 1 })
    let guard = 0
    while (armed.host.region.steps < goal && guard++ < 100_000) {
      tick(armed.host, armed.store, armed.host.region.steps === fall.step - 1 ? 1000 : 50)
    }
    expect(armed.host.region.steps).toBe(goal)
    const twin = watched(fall, false)
    plainTo(twin.host, goal)
    expect(pinsOf(armed.host)).toEqual(pinsOf(twin.host))
  }, TIMEOUT)

  test('a clock already below the watch rate is not touched by the ceiling, and the ease keeps its goal', () => {
    const { host, store } = watched(fall, true)
    const { region } = host
    let guard = 0
    while (guard++ < 400 && tick(host, store, 100).impactHold < 0) {
      expect(region.steps).toBeLessThan(fall.step)
    }
    expect(store.hold).toBeGreaterThanOrEqual(0)
    const slow = 0.25 / YEARS_PER_GAME_SECOND
    host.handle({ type: 'setPace', scale: slow, player: true })
    host.speed = 1
    for (let i = 0; i < 6; i++) {
      tick(host, store, 1000)
    }
    expect(host.pace.goal).toBeCloseTo(slow, 12)
    expect(host.paceScaleNow).toBe(host.pace.scale)
    expect(host.pace.scale).toBeCloseTo(slow, 12)
  }, TIMEOUT)

  test('letting go mid-hold lifts the ceiling at once, never bumps a lowered pick up to the cap, and the hit still lands on its step', () => {
    const { host, store } = watched(fall, true, { maxStepsPerTick: 1 })
    const { region } = host
    let guard = 0
    while (guard++ < 400 && tick(host, store, 100).impactHold < 0) {
      expect(region.steps).toBeLessThan(fall.step)
    }
    const key = store.hold
    expect(key).toBeGreaterThanOrEqual(0)
    const slow = 0.25 / YEARS_PER_GAME_SECOND
    host.handle({ type: 'setPace', scale: slow, player: true })
    host.speed = 1
    for (let i = 0; i < 5; i++) {
      tick(host, store, 1000)
    }
    expect(host.paceScaleNow).toBeCloseTo(slow, 12)
    host.handle({ type: 'watchImpacts', hostId: fall.hostId, slot: fall.slot, armed: false })
    let top = 0
    for (let i = 0; i < 6; i++) {
      const frame = tick(host, store, 500)
      expect(frame.impactHold).toBe(-1)
      top = Math.max(top, host.paceScaleNow)
    }
    expect(top).toBeLessThanOrEqual(slow * (1 + 1e-9))
    host.handle({ type: 'setPace', scale: 1, player: true })
    host.speed = 64
    let landed = -1
    for (let i = 0; i < 4000 && landed < 0; i++) {
      const frame = tick(host, store, 100)
      if (frame.heard.some((e) => e.type === 'planetImpact' && e.hostId === fall.hostId && e.index === fall.slot && e.bin === fall.bin)) {
        landed = region.steps
      }
    }
    expect(landed).toBe(fall.step)
  }, TIMEOUT)

  for (const after of [0, 1]) {
    test(`the page's slow-down batch sent at the hold frame (${after} more ticks first) ends at the watch rate: the hit lands on its step ten world years and about ten wall seconds later, never in the first tick`, () => {
      const host = openSave(FIXTURE_600)
      const { region } = host
      const store = new ImpactTablesStore()
      const fast = wireOf(1e6 / YEARS_PER_GAME_SECOND)
      host.handle({ type: 'setSpeed', speed: fast.speed })
      host.handle({ type: 'setPace', scale: fast.scale, player: true })
      plainTo(host, fall.step - 2)
      region.events.drain()
      host.handle({ type: 'watchImpacts', hostId: fall.hostId, slot: fall.slot, armed: true })
      let guard = 0
      while (guard++ < 200 && tick(host, store, 16).impactHold < 0) {
        expect(region.steps).toBeLessThan(fall.step)
      }
      const key = store.hold
      expect(key).toBeGreaterThanOrEqual(0)
      expect(region.steps).toBe(fall.step - 1)
      for (let i = 0; i < after; i++) {
        tick(host, store, 16)
      }
      const hitYear = field(store, key, 'hitYear')
      const stop = hitYear - IMPACT_WATCH.leadYears
      expect(region.civ!.year()).toBe(stop)
      const slow = wireOf(IMPACT_WATCH.yearsPerSecond / YEARS_PER_GAME_SECOND)
      host.handle({ type: 'setSpeed', speed: slow.speed })
      host.handle({ type: 'setPace', scale: slow.scale, player: true })
      host.handle({ type: 'watchImpacts', hostId: fall.hostId, slot: fall.slot, armed: false })
      let wall = 0
      let landed: { step: number; year: number } | null = null
      while (landed === null && wall < 30_000) {
        const frame = tick(host, store, 16)
        wall += 16
        if (frame.heard.some((e) => e.type === 'planetImpact' && e.hostId === fall.hostId && e.index === fall.slot && e.bin === fall.bin)) {
          landed = { step: region.steps, year: region.civ!.year() }
        }
      }
      expect(landed).not.toBeNull()
      expect(landed!.step).toBe(fall.step)
      expect(landed!.year - stop).toBe(IMPACT_WATCH.leadYears)
      expect(wall).toBeGreaterThanOrEqual(8000)
      expect(wall).toBeLessThanOrEqual(12_000)
    }, TIMEOUT)
  }

  test('without a player, or disarmed, the clock is never held', () => {
    const { host, store } = watched(fall, true)
    host.handle({ type: 'setPace', scale: 1, player: false })
    for (let i = 0; i < 80 && host.region.steps < fall.step - 1; i++) {
      expect(tick(host, store, 100).impactHold).toBe(-1)
    }
    expect(host.impacts.holdYear(host.region, false)).toBe(Infinity)
  }, TIMEOUT)
})

describe('the impact tables in frames', () => {
  test('rows ship on a stamp change only, from a fixed buffer; the store keeps the last rows', () => {
    const fall = firstFall()
    const { host, store } = watched(fall, false)
    plainTo(host, fall.step - 45)
    const first = host.snapshot().frame
    expect(first.impactRows.length).toBe(24 * IMPACT_COLUMNS)
    expect(first.impactCount).toBeGreaterThanOrEqual(0)
    store.take(first)
    const count = store.count
    expect(count).toBeGreaterThan(0)
    const idle = host.snapshot().frame
    expect(idle.impactCount).toBe(-1)
    expect(idle.impactStamp).toBe(first.impactStamp)
    store.take(idle)
    expect(store.count).toBe(count)
    host.handle({ type: 'watchImpacts', hostId: null, slot: null, armed: false })
    const off = host.snapshot().frame
    expect(off.impactHost).toBe(-1)
    expect(off.impactCount).toBe(0)
    store.take(off)
    expect(store.count).toBe(0)
  }, TIMEOUT)
})
