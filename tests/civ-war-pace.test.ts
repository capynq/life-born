import { describe, expect, test } from 'bun:test'
import { CivBook, type CivInfo } from '../src/app/civBook'
import { CivHold } from '../src/app/civHold'
import { WAR_WORDS } from '../src/app/civHold.constants'
import { rateOfStop, STOP, TheirPace, type PaceCiv } from '../src/app/theirPace'
import { WAR_LINGER_MS } from '../src/app/theirPace.constants'
import { PaceControl } from '../src/app/paceControl'
import { ResumeGate } from '../src/app/resumeGate'
import { WatchMode } from '../src/app/watchMode'
import { WorldWatch, type WorldPlace } from '../src/app/worldWatch'
import { WORLD_ROW_COLUMNS, WORLD_ROW_NAMES } from '../src/features/worlds/frame'
import { SPEED_LADDER, stopOfYears, wireOf } from '../src/speedLadder'
import { STAGE } from '../src/systems/civ/config'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { holdTip } from '../src/ui/clockDock'
import { SpeedControl } from '../src/ui/speed'
import type { FrameData } from '../src/worker/protocol'
import { SimHost } from '../src/worker/simHost'
import { WorldTablesStore } from '../src/worker/worldTables'

/* While the home world of a watched or looked-at civilisation is at war, its people's clock is no faster than 10 years a second (LB-133). */

const SEED = 7
const HOST = 501
const SLOT = 2
const YR = (years: number): number => SPEED_LADDER[stopOfYears(years)]

const people = (over: Partial<PaceCiv> = {}): PaceCiv => ({ id: 3, parent: -1, stage: STAGE.settled, stageYear: 1_000_000, born: 0, ice: false, ...over })

describe('the war stop of their pace', () => {
  test('a home stage drops to 10 yr/s at war and is as it was at peace', () => {
    const stages: [Partial<PaceCiv>, number][] = [
      [{ stage: STAGE.settled }, STOP.yr100],
      [{ stage: STAGE.worldwide }, STOP.yr10],
      [{ stage: STAGE.spacefaring }, STOP.yr100],
      [{ stage: STAGE.spacefaring, ice: true }, STOP.kyr1],
    ]
    for (const [over, peace] of stages) {
      expect(new TheirPace(SEED).choose(people(over), 1_000_050, 0)).toBe(peace)
      const war = new TheirPace(SEED)
      expect(war.choose(people(over), 1_000_050, 0, true)).toBe(STOP.yr10)
      expect(war.slowedForWar).toBe(true)
    }
  })

  test('a rising people is not slowed: its world fights no wars', () => {
    const rising = people({ stage: STAGE.rising, stageYear: 1_000_000, born: 1_000_000 })
    const before = new TheirPace(SEED).choose(rising, rising.born, 0)
    const war = new TheirPace(SEED)
    expect(war.choose(rising, rising.born, 0, true)).toBe(before)
    expect(war.slowedForWar).toBe(false)
  })

  test('the slow stop lingers after the last war, and a new war within the linger continues it', () => {
    const pace = new TheirPace(SEED)
    const civ = people()
    expect(pace.choose(civ, 1_000_050, 0, true)).toBe(STOP.yr10)
    expect(pace.choose(civ, 1_000_060, WAR_LINGER_MS - 1)).toBe(STOP.yr10)
    expect(pace.slowedForWar).toBe(true)
    expect(pace.choose(civ, 1_000_070, WAR_LINGER_MS - 1, true)).toBe(STOP.yr10)
    expect(pace.choose(civ, 1_000_080, 2 * WAR_LINGER_MS - 2)).toBe(STOP.yr10)
    expect(pace.choose(civ, 1_000_090, 2 * WAR_LINGER_MS - 1)).toBe(STOP.yr100)
    expect(pace.slowedForWar).toBe(false)
  })

  test('a stage change keeps the linger; another civ and a reset do not', () => {
    const stage = new TheirPace(SEED)
    stage.choose(people(), 1_000_050, 0, true)
    expect(stage.choose(people({ stage: STAGE.spacefaring }), 1_000_060, 100)).toBe(STOP.yr10)
    const other = new TheirPace(SEED)
    other.choose(people(), 1_000_050, 0, true)
    expect(other.choose(people({ id: 4 }), 1_000_060, 100)).toBe(STOP.yr100)
    const reset = new TheirPace(SEED)
    reset.choose(people(), 1_000_050, 0, true)
    reset.reset()
    expect(reset.choose(people(), 1_000_060, 100)).toBe(STOP.yr100)
  })

  test('among the stars a war changes nothing', () => {
    const pace = new TheirPace(SEED)
    expect(pace.choose(people({ stage: STAGE.starfaring }), 1_000_050, 0, true)).toBe(STOP.x2)
    expect(pace.slowedForWar).toBe(false)
  })
})

function civ(over: Partial<CivInfo> = {}): CivInfo {
  return { id: 3, parent: -1, homeHost: HOST, slot: SLOT, capitalSys: -1, galaxy: 0, birthGalaxy: 0, stage: STAGE.settled, stageYear: 1_000_000, born: 0, lights: 0, peak: 0, tpMask: 0, flags: 0, pattern: -1, patternStart: 0, K: 0.5, P: 0.5, cover: 0.2, seatHost: HOST, seatSlot: SLOT, lostHost: -1, lostSlot: -1, lostAt: -1, ring: 0, homeSys: -1, lostConflict: 0, dK: 0, dP: 0, endIn: -1, ...over }
}

function rig(info: CivInfo, pick = 1) {
  let drops = 0
  const book = new CivBook()
  book.civs.set(info.id, info)
  book.worldYear = 1_000_050
  const state = { latest: null as unknown as FrameData, war: false, now: 0 }
  const next = (): void => {
    state.latest = { id: [HOST], sysId: [HOST], count: 1 } as unknown as FrameData
  }
  next()
  const sel = { star: HOST as number | null }
  const speed = new SpeedControl(pick)
  const hold = new CivHold({
    seed: SEED,
    book,
    client: { get latest() { return state.latest } },
    selector: { snapshot: () => ({ star: sel.star, planet: 'Home', galaxy: null }), planet: { index: SLOT } },
    speed,
    watching: () => false,
    busy: () => false,
    now: () => state.now,
    atWar: (id) => id === info.id && state.war,
    dropAtOnce: () => void drops++,
  })
  const at = (ms: number, war: boolean): number | null => {
    state.now = ms
    state.war = war
    next()
    return hold.rate()
  }
  return { hold, speed, sel, at, drops: () => drops }
}

describe('the hold while their home world is at war', () => {
  test('drops to 10 yr/s, says it is a war, and comes back after the linger', () => {
    const t = rig(civ())
    expect(t.at(0, false)).toBe(YR(100))
    expect(t.hold.view?.age).toBe('farming age')
    expect(t.hold.info?.war).toBe(false)
    expect(t.at(100, true)).toBe(YR(10))
    expect(t.hold.view?.age).toBe(WAR_WORDS)
    expect(holdTip(t.hold.view!, 1)).toContain('their war would pass in a blink')
    expect(t.at(200, false)).toBe(YR(10))
    expect(t.hold.view?.age).toBe(WAR_WORDS)
    expect(t.at(100 + WAR_LINGER_MS, false)).toBe(YR(100))
    expect(t.hold.view?.age).toBe('farming age')
    expect(t.hold.released).toBe(false)
  })

  test('the city age keeps its 10 yr/s and says war while there is one', () => {
    const t = rig(civ({ stage: STAGE.worldwide }))
    expect(t.at(0, false)).toBe(YR(10))
    expect(t.hold.view?.age).toBe('city age')
    expect(t.at(100, true)).toBe(YR(10))
    expect(t.hold.view?.age).toBe(WAR_WORDS)
  })

  test('the change of stop is no pick: a pick made while held for a war still lets go', () => {
    const t = rig(civ())
    t.at(0, false)
    t.at(100, true)
    expect(t.hold.released).toBe(false)
    t.speed.setRate(YR(250))
    expect(t.at(200, true)).toBeNull()
    expect(t.hold.released).toBe(true)
  })

  test('a release holds through a war beginning and ending, until the selection changes', () => {
    const t = rig(civ())
    t.at(0, false)
    t.hold.release()
    expect(t.at(100, true)).toBeNull()
    expect(t.at(100 + 2 * WAR_LINGER_MS, false)).toBeNull()
    expect(t.hold.released).toBe(true)
    t.sel.star = null
    t.at(5000, true)
    t.sel.star = HOST
    expect(t.at(5100, true)).toBe(YR(10))
  })

  test('a pick at or slower than 10 yr/s is left alone', () => {
    expect(rig(civ(), YR(10)).at(0, true)).toBeNull()
    expect(rig(civ(), YR(1)).at(0, true)).toBeNull()
  })

  test('a war does not start a hold where the age itself would not pass in a blink', () => {
    expect(rig(civ(), YR(500)).at(0, true)).toBeNull()
  })

  test('asks for a drop only when a war begins on a hold already in force', () => {
    const t = rig(civ())
    t.at(0, false)
    expect(t.drops()).toBe(0)
    t.at(100, true)
    expect(t.drops()).toBe(1)
    t.at(200, true)
    t.at(300, false)
    t.at(400, true)
    t.at(500, false)
    expect(t.drops()).toBe(1)
    t.at(500 + WAR_LINGER_MS, false)
    expect(t.drops()).toBe(1)
    t.at(600 + WAR_LINGER_MS, true)
    expect(t.drops()).toBe(2)
  })

  test('no drop where the war does not lower a hold in force', () => {
    const alreadyAtWar = rig(civ())
    alreadyAtWar.at(0, true)
    alreadyAtWar.at(100, true)
    expect(alreadyAtWar.drops()).toBe(0)
    const city = rig(civ({ stage: STAGE.worldwide }))
    city.at(0, false)
    city.at(100, true)
    expect(city.drops()).toBe(0)
    const released = rig(civ())
    released.at(0, false)
    released.hold.release()
    released.at(100, true)
    expect(released.drops()).toBe(0)
  })

  test('the looked-at civ is named only in its fast ages', () => {
    const fast = rig(civ())
    fast.at(0, false)
    expect(fast.hold.lookedCiv).toBe(3)
    const stars = rig(civ({ stage: STAGE.starfaring }))
    stars.at(0, false)
    expect(stars.hold.lookedCiv).toBe(-1)
  })
})

function watchOf(rows: Partial<Record<(typeof WORLD_ROW_NAMES)[number], number>>[]) {
  const store = new WorldTablesStore()
  store.rows = new Float64Array(rows.length * WORLD_ROW_COLUMNS)
  rows.forEach((row, r) => WORLD_ROW_NAMES.forEach((name, k) => (store.rows[r * WORLD_ROW_COLUMNS + k] = row[name] ?? (name === 'ended' ? -1 : 0))))
  store.rowsStamp = 1
  const sent: (WorldPlace | null)[] = []
  return { watch: new WorldWatch({ worlds: store, watchWorld: (w) => void sent.push(w) }), sent }
}

describe('the war on a home world', () => {
  test('is read from the living record only', () => {
    expect(watchOf([{ civ: 3, sysId: 40, slot: 2, wars: 1 }]).watch.atWar(3)).toBe(true)
    expect(watchOf([{ civ: 3, sysId: 40, slot: 2, wars: 0 }]).watch.atWar(3)).toBe(false)
    expect(watchOf([{ civ: 3, sysId: 40, slot: 2, wars: 2, ended: 900 }]).watch.atWar(3)).toBe(false)
    expect(watchOf([{ civ: 3, sysId: 40, slot: 2, wars: 2, ended: 900 }, { civ: 3, sysId: 40, slot: 2, wars: 0 }]).watch.atWar(3)).toBe(false)
    expect(watchOf([{ civ: 3, sysId: 40, slot: 2, wars: 1 }]).watch.atWar(-1)).toBe(false)
  })

  test('the looked-at civ\'s home is watched when nothing else is, so its row keeps moving', () => {
    const t = watchOf([{ civ: 3, sysId: 40, slot: 2 }, { civ: 7, sysId: 90, slot: 1 }])
    expect(t.watch.sync(-1, null, 3)).toEqual({ sysId: 40, slot: 2 })
    expect(t.watch.sync(-1, { sysId: 90, slot: 1 }, 3)).toEqual({ sysId: 90, slot: 1 })
    expect(t.watch.sync(7, null, 3)).toEqual({ sysId: 90, slot: 1 })
    expect(t.watch.sync(-1, null, -1)).toBeNull()
  })
})

describe('watch mode at war', () => {
  test('sets the war stop as their pace, not as the player\'s pick, and goes back after the linger', () => {
    const speed = new SpeedControl(1)
    const book = new CivBook()
    book.civs.set(3, civ())
    book.worldYear = 1_000_050
    const state = { war: false, now: 0 }
    let drops = 0
    const { rateBy } = WatchMode.prototype as unknown as { rateBy: unknown }
    const mode = { civ: 3, mode: 'theirs', applied: Number.NaN, pace: new TheirPace(SEED), rateBy, d: { speed, book, held: () => false, syncSpeed: () => {}, world: { watch: { atWar: () => state.war } }, slowed: () => false, dropAtOnce: () => void drops++ } }
    const step = (ms: number, war: boolean): number => {
      state.war = war
      ;(WatchMode.prototype as unknown as { stepClock(this: typeof mode, at: number): void }).stepClock.call(mode, ms)
      return speed.speed
    }
    expect(step(0, false)).toBe(YR(100))
    expect(drops).toBe(0)
    expect(step(100, true)).toBe(rateOfStop(STOP.yr10))
    expect(drops).toBe(1)
    expect(step(200, false)).toBe(YR(10))
    expect(step(100 + WAR_LINGER_MS, false)).toBe(YR(100))
    expect(drops).toBe(1)
    expect(mode.mode).toBe('theirs')
    speed.setRate(YR(250))
    expect(step(4000, true)).toBe(YR(250))
    expect(mode.mode).toBe('player')
  })
})

describe('the drop as PaceControl sends it', () => {
  const rigPace = () => {
    const speed = new SpeedControl(1)
    const state = { hold: YR(100) as number | null }
    const sent: string[] = []
    const pace = new PaceControl({ client: { setSpeed: (v) => sent.push(`speed ${v}`), setPace: (scale, _player, now) => sent.push(`pace ${scale}${now ? ' now' : ''}`) }, speed, hold: () => state.hold })
    pace.step(true)
    sent.length = 0
    return { speed, state, sent, pace }
  }
  const scaleOf = (years: number): number => wireOf(YR(years)).scale

  test('goes out with the slower scale alone, once, and never through speed 0', () => {
    const t = rigPace()
    t.state.hold = YR(10)
    t.pace.dropAtOnce()
    t.pace.step(true)
    expect(t.sent).toEqual([`pace ${scaleOf(10)} now`, `speed ${wireOf(YR(10)).speed}`])
    t.sent.length = 0
    t.state.hold = YR(5)
    t.pace.step(true)
    expect(t.sent[0]).toBe(`pace ${scaleOf(5)}`)
  })

  test('a rise never goes out at once, and a paused clock stays paused and forgets the drop', () => {
    const t = rigPace()
    t.state.hold = YR(250)
    t.pace.dropAtOnce()
    t.pace.step(true)
    expect(t.sent[0]).toBe(`pace ${scaleOf(250)}`)
    t.sent.length = 0
    t.speed.togglePause()
    t.pace.sync()
    t.state.hold = YR(10)
    t.pace.dropAtOnce()
    t.pace.step(true)
    expect(t.sent).toEqual(['speed 0', 'speed 0'])
    t.sent.length = 0
    t.speed.togglePause()
    t.pace.sync()
    expect(t.sent[0]).toBe(`pace ${scaleOf(10)}`)
  })

  test('a resting resume gate is not woken by it', () => {
    const speed = new SpeedControl(1)
    const state = { hold: YR(100) }
    const speeds: number[] = []
    const gate = new ResumeGate(true)
    const pace = new PaceControl({ client: { setSpeed: (v) => speeds.push(v), setPace: () => {} }, speed, hold: () => state.hold, gate })
    gate.attach({ latest: () => null, read: () => null, now: () => 0 })
    pace.step(true)
    state.hold = YR(10)
    pace.dropAtOnce()
    pace.step(true)
    expect(speeds.every((v) => v === 0)).toBe(true)
    expect(pace.resting).toBe(true)
  })
})

describe('a war beginning on a running host', () => {
  const FRAME_MS = 16

  const run = (atOnce: boolean) => {
    const host = new SimHost({ seed: 4, threads: 0, budgetMs: Infinity })
    host.handle({ type: 'command', command: { type: 'bang' } })
    for (let k = 0; k < 40; k++) {
      host.region.step()
    }
    const book = new CivBook()
    book.civs.set(3, civ())
    book.worldYear = 1_000_050
    const state = { latest: null as unknown as FrameData, war: false, now: 0 }
    const next = (): void => {
      state.latest = { id: [HOST], sysId: [HOST], count: 1 } as unknown as FrameData
    }
    next()
    const speed = new SpeedControl(1)
    let pace: PaceControl | null = null
    const hold = new CivHold({ seed: SEED, book, client: { get latest() { return state.latest } }, selector: { snapshot: () => ({ star: HOST, planet: 'Home', galaxy: null }), planet: { index: SLOT } }, speed, watching: () => false, busy: () => false, now: () => state.now, atWar: () => state.war, dropAtOnce: () => (atOnce ? pace?.dropAtOnce() : undefined) })
    const speeds: number[] = []
    pace = new PaceControl({ client: { setSpeed: (v) => { speeds.push(v); host.handle({ type: 'setSpeed', speed: v }) }, setPace: (s, p, now) => host.handle({ type: 'setPace', scale: s, player: p, now }) }, speed, hold: () => hold.rate() })
    const frame = () => {
      state.now += FRAME_MS
      next()
      const out = host.tick(FRAME_MS).frame
      pace.step(true)
      return out
    }
    for (let t = 0; t < 4000; t += FRAME_MS) {
      frame()
    }
    speeds.length = 0
    const start = host.tick(0).frame.worldYear
    state.war = true
    let year = start
    for (let t = 0; t < 1000; t += FRAME_MS) {
      year = frame().worldYear
    }
    const lost = year - start
    state.war = false
    const scales: number[] = []
    for (let t = 0; t < WAR_LINGER_MS + 1000; t += FRAME_MS) {
      scales.push(frame().paceScale)
    }
    const between = scales.filter((v) => v > wireOf(YR(10)).scale * 1.01 && v < wireOf(YR(100)).scale * 0.99).length
    return { lost, speeds, between, back: scales[scales.length - 1], host }
  }

  const atWarYears = (ms: number): number => (10 * ms) / 1000

  test('the clock is at 10 yr/s at once, never paused, and the way back up still eases', () => {
    const eased = run(false)
    const dropped = run(true)
    expect(eased.lost).toBeGreaterThan(atWarYears(1000) + 10)
    expect(dropped.lost).toBeLessThanOrEqual(atWarYears(1000) + 2)
    expect(dropped.speeds.every((v) => v === wireOf(YR(100)).speed)).toBe(true)
    expect(dropped.between).toBeGreaterThan(10)
    expect(dropped.back).toBeCloseTo(wireOf(YR(100)).scale, 12)
  }, 60_000)

  test('an open ask keeps its ceiling through the drop', () => {
    const host = new SimHost({ seed: 4, threads: 0, budgetMs: Infinity })
    const wire = wireOf(YR(100))
    host.handle({ type: 'setSpeed', speed: wire.speed })
    host.handle({ type: 'setPace', scale: wire.scale, player: true })
    Object.defineProperty(host.civPacer, 'asking', { get: () => true })
    host.handle({ type: 'setPace', scale: wireOf(YR(10)).scale, player: true, now: true })
    expect(host.speed).toBe(wire.speed)
    expect(host.paceScaleNow * host.speed * YEARS_PER_GAME_SECOND).toBeCloseTo(1, 9)
  })
})
