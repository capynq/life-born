import { describe, expect, test } from 'bun:test'
import { yearsToHit } from '../src/app/impactClock'
import { ImpactLook, type ImpactInput } from '../src/app/impactLook'
import { IMPACT_AFTERGLOW_MS } from '../src/app/impact.constants'
import { systemOfStar, type SystemSpec } from '../src/systems'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { planetAnchorInto } from '../src/render/planets'
import { IMPACT_COL, IMPACT_COLUMNS, IMPACT_FLAG, IMPACT_ROW_CAP } from '../src/worker/impactTables'
import type { FrameData } from '../src/worker/protocol'

const SEED = 1
const HOST = 5
const KEY = 4242
const HIT_STEP = 1000
const HIT_EPOCH = 1000.4
const HIT_YEAR = Math.floor(HIT_EPOCH * YEARS_PER_GAME_SECOND)

function systemWithPlanets(): SystemSpec {
  for (let id = 1; id < 10000; id++) {
    const spec = systemOfStar(SEED, id)
    if (spec.planets.length > 0) {
      return spec
    }
  }
  throw new Error('no system')
}

const spec = systemWithPlanets()
const planet = spec.planets[0]

interface FrameOptions {
  steps?: number
  slow?: boolean
  host?: number
  stamp?: number
  rows?: { key?: number; flags?: number; hitStep?: number; hitYear?: number }[] | null
  hold?: number
  mask?: number
  ids?: number[]
}

function frameOf(o: FrameOptions = {}): FrameData {
  const rows = new Float64Array(IMPACT_ROW_CAP * IMPACT_COLUMNS)
  const list = o.rows ?? []
  list.forEach((row, k) => {
    const at = k * IMPACT_COLUMNS
    rows[at + IMPACT_COL.key] = row.key ?? KEY
    rows[at + IMPACT_COL.slot] = planet.index
    rows[at + IMPACT_COL.tier] = 3
    rows[at + IMPACT_COL.flags] = row.flags ?? 0
    rows[at + IMPACT_COL.hitStep] = row.hitStep ?? HIT_STEP
    rows[at + IMPACT_COL.hitYear] = row.hitYear ?? HIT_YEAR
    rows[at + IMPACT_COL.hitEpoch] = HIT_EPOCH
    rows[at + IMPACT_COL.approach] = 0.3
    rows[at + IMPACT_COL.sizeKm] = 300
    rows[at + IMPACT_COL.shape] = 99
  })
  return {
    steps: o.steps ?? 0,
    paceScale: o.slow === true ? 0.01 : 1,
    worldYear: 0,
    speed: 1,
    count: (o.ids ?? [HOST]).length,
    id: Uint32Array.from(o.ids ?? [HOST]),
    sysMask: Uint32Array.of(o.mask ?? 0),
    mass: Float32Array.of(12),
    impactHost: o.host ?? HOST,
    impactStamp: o.stamp ?? 1,
    impactCount: o.rows === null ? -1 : list.length,
    impactRows: rows,
    impactHold: o.hold ?? -1,
  } as unknown as FrameData
}

type Call = [number | null, number | null, boolean]

function lookWith(calls: Call[]): ImpactLook {
  return new ImpactLook({ client: { watchImpacts: (host, slot, armed) => calls.push([host, slot, armed]) }, lookup: { systemAround: () => spec } })
}

function input(frame: FrameData, o: Partial<ImpactInput> = {}): ImpactInput {
  return { frame, systemTime: HIT_EPOCH - 5 / YEARS_PER_GAME_SECOND, systemAlpha: 1, at: 0, star: HOST, slot: planet.index, armed: false, ...o }
}

describe('the clock a hit is counted on (LB-129 P1)', () => {
  test('it is continuous across the rung change to within a year, never negative, and 0 at the hit on either clock', () => {
    let worst = 0
    for (const before of [800, 120, 30, 9, 1.5, 0.2, 0]) {
      const t = HIT_EPOCH - before / YEARS_PER_GAME_SECOND
      const slowV = Math.floor(t * YEARS_PER_GAME_SECOND) / YEARS_PER_GAME_SECOND
      worst = Math.max(worst, Math.abs(yearsToHit(HIT_YEAR, HIT_EPOCH, slowV, true) - yearsToHit(HIT_YEAR, HIT_EPOCH, t, false)))
    }
    expect(worst).toBeLessThan(1)
    expect(yearsToHit(HIT_YEAR, HIT_EPOCH, HIT_YEAR / YEARS_PER_GAME_SECOND, true)).toBe(0)
    expect(yearsToHit(HIT_YEAR, HIT_EPOCH, HIT_EPOCH, false)).toBe(0)
    expect(yearsToHit(HIT_YEAR, HIT_EPOCH, HIT_EPOCH + 3, false)).toBe(0)
    expect(yearsToHit(HIT_YEAR, HIT_EPOCH, HIT_EPOCH - 10 / YEARS_PER_GAME_SECOND, false)).toBeCloseTo(10, 6)
  })
})

describe('the watch is sent from one place and costs nothing out of the system view', () => {
  test('no system at system zoom: one call, nothing held, nothing per frame', () => {
    const calls: Call[] = []
    const look = lookWith(calls)
    const frame = frameOf({ rows: [{}] })
    for (let k = 0; k < 6; k++) {
      look.step(input(frame, { star: null, slot: null, systemAlpha: 0 }))
    }
    expect(calls).toEqual([[null, null, false]])
    for (let k = 0; k < 6; k++) {
      look.step(input(frame, { systemAlpha: 0.3 }))
    }
    expect(calls).toEqual([[null, null, false]])
    expect(look.set.items.length).toBe(0)
    look.step(input(frame, { systemAlpha: 1, armed: true }))
    expect(calls[calls.length - 1]).toEqual([HOST, planet.index, true])
    look.step(input(frame, { systemAlpha: 1, armed: true }))
    expect(calls.length).toBe(2)
    look.step(input(frame, { systemAlpha: 0.2 }))
    expect(calls[calls.length - 1]).toEqual([null, null, false])
    expect(calls.length).toBe(3)
    expect(look.set.items.length).toBe(0)
    expect(look.set.hostId).toBe(-1)
  })

  test('no slot selected: the host is watched with no slot and nothing armed', () => {
    const calls: Call[] = []
    const look = lookWith(calls)
    look.step(input(frameOf(), { slot: null, armed: true }))
    expect(calls).toEqual([[HOST, null, false]])
  })

  test('rows of another host are not trusted', () => {
    const look = lookWith([])
    look.store.take(frameOf({ rows: [{}], host: HOST + 1 }))
    look.step(input(frameOf({ host: HOST + 1 })))
    expect(look.set.items.length).toBe(0)
  })
})

describe('an impactor falls, lands, glows and goes', () => {
  function started(slow: boolean, flags = 0): { look: ImpactLook; frame: FrameData } {
    const look = lookWith([])
    const frame = frameOf({ rows: [{ flags }], slow })
    look.store.take(frame)
    look.step(input(frame, { systemTime: slow ? HIT_YEAR / YEARS_PER_GAME_SECOND - 5 / YEARS_PER_GAME_SECOND : HIT_EPOCH - 5 / YEARS_PER_GAME_SECOND }))
    return { look, frame }
  }

  test('its years count down on the planets clock and its drawn head ends on the planet', () => {
    for (const slow of [false, true]) {
      const { look } = started(slow)
      const item = look.set.items[0]
      expect(item.years).toBeCloseTo(5, 3)
      expect(item.landed).toBe(false)
      const at = slow ? HIT_YEAR / YEARS_PER_GAME_SECOND : HIT_EPOCH
      const landing = frameOf({ rows: [{}], slow, steps: HIT_STEP })
      look.step(input(landing, { systemTime: at, at: 10 }))
      expect(item.landed).toBe(true)
      expect(item.years).toBe(0)
      const anchor = { x: 0, y: 0 }
      planetAnchorInto(anchor, 300, 200, 400, planet, at)
      expect(Math.abs(300 + item.dx * 400 - anchor.x)).toBeLessThan(0.01)
      expect(Math.abs(200 + item.dy * 400 - anchor.y)).toBeLessThan(0.01)
    }
  })

  test('the end is where the planet is drawn at the hit on the clock of the rung, even when the world year runs a game-s off the epoch clock', () => {
    const hitYear = Math.floor((HIT_EPOCH - 1.3) * YEARS_PER_GAME_SECOND)
    const look = lookWith([])
    const anchor = { x: 0, y: 0 }
    for (const slow of [true, false, true]) {
      const frame = frameOf({ rows: [{ hitYear }], slow })
      look.store.take(frame)
      const at = slow ? hitYear / YEARS_PER_GAME_SECOND : HIT_EPOCH
      look.step(input(frame, { systemTime: at - 2 / YEARS_PER_GAME_SECOND }))
      const item = look.set.items[0]
      planetAnchorInto(anchor, 300, 200, 400, planet, at)
      expect(Math.abs(300 + item.endDx * 400 - anchor.x)).toBeLessThan(0.01)
      expect(Math.abs(200 + item.endDy * 400 - anchor.y)).toBeLessThan(0.01)
      expect(item.years).toBeCloseTo(2, 3)
    }
  })

  test('a landed row that left the table stays an afterglow, then goes; its flash fades from 1', () => {
    const { look } = started(false)
    const gone = frameOf({ rows: [], stamp: 2, steps: HIT_STEP })
    look.store.take(gone)
    look.step(input(gone, { systemTime: HIT_EPOCH, at: 100 }))
    expect(look.set.items.length).toBe(1)
    expect(look.landedOf(planet.index)?.glow).toBe(1)
    expect(look.liveItem(KEY)).toBeUndefined()
    look.step(input(gone, { systemTime: HIT_EPOCH, at: 100 + IMPACT_AFTERGLOW_MS / 2 }))
    expect(look.landedOf(planet.index)?.glow).toBeCloseTo(0.5, 6)
    look.step(input(gone, { systemTime: HIT_EPOCH, at: 100 + IMPACT_AFTERGLOW_MS }))
    expect(look.set.items.length).toBe(0)
  })

  test('a row that vanishes before its step (a re-derive) is dropped with no flash', () => {
    const { look } = started(false)
    const gone = frameOf({ rows: [], stamp: 2, steps: HIT_STEP - 50 })
    look.store.take(gone)
    look.step(input(gone, { at: 100 }))
    expect(look.set.items.length).toBe(0)
  })

  test('a normal landing, with the host in the frame and the slot there, still flashes', () => {
    const { look } = started(false)
    const gone = frameOf({ rows: [], stamp: 2, steps: HIT_STEP, mask: 0 })
    look.store.take(gone)
    look.step(input(gone, { at: 100 }))
    expect(look.landedOf(planet.index)?.glow).toBe(1)
  })

  test('a hit whose host left the frame in its landing step is dropped with no flash', () => {
    const { look } = started(false)
    const gone = frameOf({ rows: [], stamp: 2, steps: HIT_STEP, ids: [HOST + 1] })
    look.store.take(gone)
    look.step(input(gone, { at: 100 }))
    expect(look.set.items.length).toBe(0)
    expect(look.landedOf(planet.index)).toBeUndefined()
  })

  test('a hit whose target slot was stripped in its landing step is dropped with no flash, leaving the table or not', () => {
    const lost = 1 << planet.index
    const { look } = started(false)
    const gone = frameOf({ rows: [], stamp: 2, steps: HIT_STEP, mask: lost })
    look.store.take(gone)
    look.step(input(gone, { at: 100 }))
    expect(look.set.items.length).toBe(0)
    expect(look.landedOf(planet.index)).toBeUndefined()
    const staying = started(false)
    staying.look.step(input(frameOf({ rows: [{}], steps: HIT_STEP, mask: lost }), { at: 100 }))
    expect(staying.look.set.items.length).toBe(0)
    expect(staying.look.landedOf(planet.index)).toBeUndefined()
  })

  test('a shielded row is exposed with its flag and never lands', () => {
    const { look } = started(false, IMPACT_FLAG.shielded)
    const item = look.set.items[0]
    expect(item.shielded).toBe(true)
    look.step(input(frameOf({ rows: [{ flags: IMPACT_FLAG.shielded }], steps: HIT_STEP + 3 }), { at: 5 }))
    expect(item.landed).toBe(false)
    const gone = frameOf({ rows: [], stamp: 2, steps: HIT_STEP + 4 })
    look.store.take(gone)
    look.step(input(gone, { at: 6 }))
    expect(look.set.items.length).toBe(0)
  })

  test('a steady frame allocates no new item', () => {
    const { look, frame } = started(false)
    const item = look.set.items[0]
    for (let k = 0; k < 50; k++) {
      look.step(input(frame, { systemTime: HIT_EPOCH - (5 - k * 0.01) / YEARS_PER_GAME_SECOND }))
    }
    expect(look.set.items[0]).toBe(item)
    expect(item.years).toBeLessThan(5)
  })
})
