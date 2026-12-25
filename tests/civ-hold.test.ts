import { describe, expect, test } from 'bun:test'
import { CivBook, type CivInfo } from '../src/app/civBook'
import { CivHold, comingAgeYears, FAST_S, inFastAge } from '../src/app/civHold'
import { PaceControl } from '../src/app/paceControl'
import { riseEndOf } from '../src/app/theirPace'
import { SPEED_LADDER, stopOfYears, yearsPerSecondOf } from '../src/speedLadder'
import { CIV_FLAG } from '../src/features/civs/frame'
import { STAGE, TP } from '../src/systems/civ/config'
import { SpeedControl } from '../src/ui/speed'
import type { FrameData } from '../src/worker/protocol'

/* LB-128, question 6: the clock slows by itself for the civilisation you look at while it is in its fast ages. */

const SEED = 7
const HOST = 501
const SLOT = 2
const YR = (years: number): number => SPEED_LADDER[stopOfYears(years)]

function civ(over: Partial<CivInfo> = {}): CivInfo {
  return { id: 3, parent: -1, homeHost: HOST, slot: SLOT, capitalSys: -1, galaxy: 0, birthGalaxy: 0, stage: STAGE.settled, stageYear: 1_000_000, born: 0, lights: 0, peak: 0, tpMask: 0, flags: 0, pattern: -1, patternStart: 0, K: 0.5, P: 0.5, cover: 0.2, seatHost: HOST, seatSlot: SLOT, lostHost: -1, lostSlot: -1, lostAt: -1, ring: 0, homeSys: -1, lostConflict: 0, dK: 0, dP: 0, endIn: -1, ...over }
}

function rig(info: CivInfo, year: number, pick = 1) {
  const book = new CivBook()
  book.civs.set(info.id, info)
  book.worldYear = year
  const frame = { id: [HOST], sysId: [HOST], count: 1 } as unknown as FrameData
  const sel = { star: HOST as number | null, planet: 'Home' as string | null, galaxy: null as number | null, index: SLOT }
  const speed = new SpeedControl(pick)
  const flags = { watching: false, busy: false }
  const hold = new CivHold({
    seed: SEED,
    book,
    client: { latest: frame },
    selector: { snapshot: () => ({ star: sel.star, planet: sel.planet, galaxy: sel.galaxy }), get planet() { return sel.planet === null ? null : { index: sel.index } } },
    speed,
    watching: () => flags.watching,
    busy: () => flags.busy,
    now: () => 0,
  })
  return { book, hold, speed, sel, flags }
}

describe('the fast ages', () => {
  test('home stages are fast until they outstay three times their usual length; a space age waiting on its leap is not', () => {
    expect(inFastAge(SEED, civ({ stage: STAGE.settled }), 1_000_000 + 1_000)).toBe(true)
    expect(inFastAge(SEED, civ({ stage: STAGE.settled }), 1_000_000 + 3 * comingAgeYears(civ()))).toBe(false)
    expect(inFastAge(SEED, civ({ stage: STAGE.worldwide }), 1_000_100)).toBe(true)
    expect(inFastAge(SEED, civ({ stage: STAGE.spacefaring }), 1_000_100)).toBe(true)
    expect(inFastAge(SEED, civ({ stage: STAGE.spacefaring, tpMask: 1 << TP.leap }), 1_000_100)).toBe(false)
    expect(inFastAge(SEED, civ({ stage: STAGE.starfaring }), 1_000_100)).toBe(false)
    expect(inFastAge(SEED, civ({ stage: STAGE.inward }), 1_000_100)).toBe(false)
    const rising = civ({ stage: STAGE.rising, stageYear: 0, born: 0 })
    const end = riseEndOf(SEED, { ...rising, ice: false }) as number
    expect(inFastAge(SEED, rising, end - 10)).toBe(true)
    expect(inFastAge(SEED, rising, end + 5_000)).toBe(false)
  })

  test('a space age under ice is read five times longer', () => {
    expect(comingAgeYears(civ({ stage: STAGE.spacefaring, flags: CIV_FLAG.ice }))).toBe(5 * comingAgeYears(civ({ stage: STAGE.spacefaring })))
  })
})

describe('the hold for the civilisation looked at', () => {
  test('at the default clock a selected farming world holds the clock at their pace, 100 yr/s', () => {
    const { hold } = rig(civ(), 1_001_000)
    expect(hold.rate()).toBe(YR(100))
    expect(hold.info?.civ).toBe(3)
    expect(hold.view?.age).toBe('farming age')
  })

  test('the city age holds at 10 yr/s and the space age at 100 (1,000 under ice)', () => {
    expect(rig(civ({ stage: STAGE.worldwide }), 1_000_050).hold.rate()).toBe(YR(10))
    expect(rig(civ({ stage: STAGE.spacefaring }), 1_000_050).hold.rate()).toBe(YR(100))
    expect(rig(civ({ stage: STAGE.spacefaring, flags: CIV_FLAG.ice }), 1_000_050).hold.rate()).toBe(YR(1_000))
  })

  test('a rise is held below the pick and gears down to farming pace as it ends', () => {
    const rising = civ({ stage: STAGE.rising, stageYear: 0, born: 0 })
    const end = riseEndOf(SEED, { ...rising, ice: false }) as number
    const early = rig(rising, 10, 8)
    const first = early.hold.rate() as number
    expect(first).toBeLessThanOrEqual(1)
    expect(yearsPerSecondOf(first)).toBeGreaterThanOrEqual((end - 10) / 10 / 2.8)
    early.book.worldYear = end - 20
    early.book.rev++
    expect(early.hold.rate()).toBe(YR(100))
  })

  test('nothing is held when the age would last a few seconds or more at the pick', () => {
    const slow = YR(250)
    expect(comingAgeYears(civ()) / yearsPerSecondOf(slow)).toBeGreaterThan(FAST_S)
    expect(rig(civ(), 1_001_000, slow).hold.rate()).toBeNull()
    expect(rig(civ({ stage: STAGE.starfaring }), 1_001_000).hold.rate()).toBeNull()
  })

  test('a pick made while held wins until the selection changes; the mark lets go the same way', () => {
    const { hold, speed, sel } = rig(civ(), 1_001_000)
    expect(hold.rate()).toBe(YR(100))
    speed.setRate(YR(250))
    expect(hold.rate()).toBeNull()
    speed.setRate(1)
    expect(hold.rate()).toBeNull()
    sel.star = null
    expect(hold.rate()).toBeNull()
    sel.star = HOST
    expect(hold.rate()).toBe(YR(100))
    hold.release()
    expect(hold.rate()).toBeNull()
    sel.star = null
    hold.rate()
    sel.star = HOST
    expect(hold.rate()).toBe(YR(100))
  })

  test('a pick on the stop already picked (the reset key at 1x, the Galaxies name, the thumb itself) also lets go', () => {
    const reset = rig(civ(), 1_001_000)
    expect(reset.hold.rate()).toBe(YR(100))
    reset.speed.reset()
    expect(reset.hold.rate()).toBeNull()
    const same = rig(civ(), 1_001_000)
    expect(same.hold.rate()).toBe(YR(100))
    same.speed.setRate(1)
    expect(same.hold.rate()).toBeNull()
  })

  test('watch mode, the opening, the tour and the finale keep the clock: no hold while they run', () => {
    const { hold, flags } = rig(civ(), 1_001_000)
    flags.watching = true
    expect(hold.rate()).toBeNull()
    flags.watching = false
    flags.busy = true
    hold.release()
    expect(hold.rate()).toBeNull()
  })

  test('PaceControl sends min(pick, hold), reports it, and the pick comes back when the hold lets go', () => {
    const { hold, speed, sel } = rig(civ(), 1_001_000)
    const sent: number[] = []
    const pace = new PaceControl({ client: { setSpeed: (v: number) => void sent.push(v), setPace: () => undefined }, speed, hold: () => null })
    pace.attachHold(() => hold.rate(), () => hold.info)
    pace.step(true)
    pace.sync()
    expect(pace.rate).toBe(YR(100))
    expect(pace.holding).toBe(YR(100))
    expect(pace.holdFor).toBe(3)
    sel.star = null
    pace.step(true)
    expect(pace.rate).toBe(1)
    expect(pace.holding).toBeNull()
  })
})
