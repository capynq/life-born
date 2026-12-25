import { beforeAll, describe, expect, test } from 'bun:test'
import { CivBook, type CivInfo } from '../src/app/civBook'
import { CivHold } from '../src/app/civHold'
import { PaceControl } from '../src/app/paceControl'
import { ResumeGate, resumeNeedsGate } from '../src/app/resumeGate'
import { RESUME_GATE } from '../src/app/resumeGate.constants'
import { CARRIER_SPEED, SPEED_LADDER, stopOfYears, wireOf } from '../src/speedLadder'
import { STAGE } from '../src/systems/civ/config'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { SpeedControl } from '../src/ui/speed'
import type { FrameData, TakenSave } from '../src/worker/protocol'
import { SimHost } from '../src/worker/simHost'

/* A save made under the civ hold resumes under it: the worker stays at rest until the page has put the selection back and the hold has decided (LB-133, finding 2). */

const SEED = 7
const HOST = 501
const SLOT = 2
const CITY_PICK = 1
const HELD = SPEED_LADDER[stopOfYears(10)]

function civ(over: Partial<CivInfo> = {}): CivInfo {
  return { id: 3, parent: -1, homeHost: HOST, slot: SLOT, capitalSys: -1, galaxy: 0, birthGalaxy: 0, stage: STAGE.worldwide, stageYear: 1_000_000, born: 0, lights: 0, peak: 0, tpMask: 0, flags: 0, pattern: -1, patternStart: 0, K: 0.5, P: 0.5, cover: 0.2, seatHost: HOST, seatSlot: SLOT, lostHost: -1, lostSlot: -1, lostAt: -1, ring: 0, homeSys: -1, lostConflict: 0, dK: 0, dP: 0, endIn: -1, ...over }
}

function boot(armed: boolean, selected = true) {
  const book = new CivBook()
  const frame = { id: [HOST], sysId: [HOST], count: 1, paceScale: 1 } as unknown as FrameData
  const state = { latest: null as FrameData | null, read: null as FrameData | null, now: 0, banged: false }
  const sel = { star: null as number | null }
  const speed = new SpeedControl(CITY_PICK)
  const hold = new CivHold({
    seed: SEED,
    book,
    client: { get latest() { return state.latest } },
    selector: { snapshot: () => ({ star: sel.star, planet: null, galaxy: null }), planet: null },
    speed,
    watching: () => false,
    busy: () => false,
    now: () => state.now,
  })
  const gate = new ResumeGate(armed)
  const sent: { speed: number[]; scale: number[] } = { speed: [], scale: [] }
  const pace = new PaceControl({ client: { setSpeed: (v) => sent.speed.push(v), setPace: (s) => sent.scale.push(s) }, speed, hold: () => hold.rate(), gate })
  gate.attach({ latest: () => state.latest, read: () => state.read, now: () => state.now })
  pace.sync()
  const firstFrame = (): void => {
    state.latest = frame
    state.read = frame
    state.banged = true
    book.civs.set(3, civ())
    book.worldYear = 1_000_050
    book.rev++
    sel.star = selected ? HOST : null
  }
  return { pace, gate, speed, state, sent, firstFrame, frame, tick: () => pace.step(state.banged), last: () => sent.speed[sent.speed.length - 1] }
}

describe('the resume gate', () => {
  test('a save with no saved selection never closes it, and the first sync is as before', () => {
    const t = boot(false)
    expect(t.pace.resting).toBe(false)
    expect(t.sent.speed).toEqual([CITY_PICK])
    expect(t.gate.closed(1e-9)).toBe(false)
  })

  test('before the first frame is read the worker is held at rest, and the pick is untouched', () => {
    const t = boot(true)
    expect(t.pace.resting).toBe(true)
    expect(t.sent.speed).toEqual([0])
    t.tick()
    t.tick()
    expect(t.last()).toBe(0)
    expect(t.pace.rate).toBe(CITY_PICK)
  })

  test('a held people: at rest through the first frames and the ease, then it runs at the held pace', () => {
    const t = boot(true)
    t.firstFrame()
    t.tick()
    expect(t.pace.holding).toBe(HELD)
    expect(t.pace.resting).toBe(true)
    expect(t.last()).toBe(0)
    expect(t.sent.scale).toEqual([wireOf(HELD).scale])
    t.state.now += 500
    t.frame.paceScale = 0.1
    t.tick()
    expect(t.pace.resting).toBe(true)
    t.frame.paceScale = wireOf(HELD).scale
    t.tick()
    expect(t.pace.resting).toBe(false)
    expect(t.last()).toBe(wireOf(HELD).speed)
    expect(t.last()).toBe(CARRIER_SPEED)
    t.frame.paceScale = 1
    t.tick()
    expect(t.pace.resting).toBe(false)
  })

  test('a held people whose ease never shows runs after the longest wait', () => {
    const t = boot(true)
    t.firstFrame()
    t.tick()
    t.state.now += RESUME_GATE.maxMs - 1
    t.tick()
    expect(t.pace.resting).toBe(true)
    t.state.now += 2
    t.tick()
    expect(t.pace.resting).toBe(false)
  })

  test('a save whose selection holds no one runs at the pick on the first frame read', () => {
    const t = boot(true, false)
    t.firstFrame()
    t.tick()
    expect(t.pace.holding).toBeNull()
    expect(t.pace.resting).toBe(false)
    expect(t.last()).toBe(CITY_PICK)
    expect(t.sent.scale).toEqual([])
  })

  test('a pick under the hold rate rests until the worker has its scale', () => {
    const t = boot(true)
    t.speed.setRate(YEAR_1)
    t.pace.sync()
    t.firstFrame()
    t.tick()
    expect(t.pace.holding).toBeNull()
    expect(t.pace.resting).toBe(true)
    t.frame.paceScale = 0.1
    t.tick()
    expect(t.pace.resting).toBe(true)
    t.frame.paceScale = wireOf(YEAR_1).scale
    t.tick()
    expect(t.last()).toBe(wireOf(YEAR_1).speed)
  })

  test('a sync before the first step cannot open the gate', () => {
    const t = boot(true)
    t.firstFrame()
    t.pace.sync()
    expect(t.pace.resting).toBe(true)
  })

  test('which resumes close it', () => {
    expect(resumeNeedsGate({ speed: 1, selectedBody: null })).toBe(false)
    expect(resumeNeedsGate({ speed: 64, selectedBody: null })).toBe(false)
    expect(resumeNeedsGate({ speed: 1, selectedBody: 3 })).toBe(true)
    expect(resumeNeedsGate({ speed: 0, selectedBody: null })).toBe(true)
    expect(resumeNeedsGate({ speed: YEAR_1, selectedBody: null })).toBe(true)
  })

  test('once open it stays open when a hold comes later', () => {
    const t = boot(true, false)
    t.firstFrame()
    t.tick()
    expect(t.pace.resting).toBe(false)
    t.state.latest = { ...t.frame, paceScale: 1 } as FrameData
    expect(t.gate.closed(1e-6)).toBe(false)
    expect(t.gate.isOpen).toBe(true)
  })

  test('a paused pick sends 0 as it always did, and the gate does not call that resting', () => {
    const t = boot(true)
    t.speed.togglePause()
    t.pace.sync()
    expect(t.last()).toBe(0)
    expect(t.pace.resting).toBe(false)
    t.firstFrame()
    t.tick()
    expect(t.last()).toBe(0)
    expect(t.pace.resting).toBe(false)
  })
})

/* The page's pace wired to a real host, frame by frame: how far the world clock runs after a resume. */

const FRAME_MS = 16
const MONTHS_3 = SPEED_LADDER[stopOfYears(0.25)]
const YEAR_1 = SPEED_LADDER[stopOfYears(1)]

let base: TakenSave
beforeAll(() => {
  const host = new SimHost({ seed: 4, threads: 0, budgetMs: Infinity })
  host.handle({ type: 'command', command: { type: 'bang' } })
  for (let k = 0; k < 40; k++) {
    host.region.step()
  }
  base = host.takeSave(0)
}, 120_000)

function wired(saved: number, selectedBody: number | null, held: () => number | null = () => null) {
  const host = new SimHost({ seed: 4, threads: 0, budgetMs: Infinity, resume: { snapshot: base.snapshot, host: base.host } })
  const state = { latest: null as FrameData | null, now: 0 }
  const speed = new SpeedControl(1)
  const gate = new ResumeGate(resumeNeedsGate({ speed: saved, selectedBody }))
  const pace = new PaceControl({
    client: { setSpeed: (v) => host.handle({ type: 'setSpeed', speed: v }), setPace: (s, p) => host.handle({ type: 'setPace', scale: s, player: p }) },
    speed,
    hold: held,
    gate,
  })
  gate.attach({ latest: () => state.latest, read: () => state.latest, now: () => state.now })
  pace.sync()
  if (saved > 0) {
    speed.setRate(saved)
  } else {
    speed.togglePause()
  }
  pace.sync()
  const startYear = host.tick(0).frame.worldYear
  const startSteps = host.region.steps
  const frame = (): void => {
    state.now += FRAME_MS
    state.latest = host.tick(FRAME_MS).frame
    pace.step(state.latest.epoch === 'cosmos')
  }
  const run = (ms: number): void => {
    for (let t = 0; t < ms; t += FRAME_MS) {
      frame()
    }
  }
  const pick = (rate: number): void => {
    speed.setRate(rate)
    pace.sync()
  }
  const pause = (): void => {
    speed.togglePause()
    pace.sync()
  }
  return { host, state, speed, pace, gate, frame, run, pick, pause, years: () => (state.latest?.worldYear ?? startYear) - startYear, steps: () => host.region.steps - startSteps }
}

const atMost = (rate: number, ms: number): number => (rate * YEARS_PER_GAME_SECOND * ms) / 1000 + 1

describe('a resume never runs faster than the rate about to be commanded', () => {
  const RUN_MS = 5000

  test('a slow pick and no saved selection', () => {
    const t = wired(YEAR_1, null)
    t.run(RUN_MS)
    expect(t.steps()).toBe(0)
    expect(t.years()).toBeLessThanOrEqual(atMost(YEAR_1, RUN_MS))
    expect(t.years()).toBeGreaterThan(0)
  })

  test('a slow pick at or under the hold rate, with a saved selection', () => {
    const t = wired(YEAR_1, 1, () => HELD)
    t.run(RUN_MS)
    expect(t.pace.holding).toBeNull()
    expect(t.years()).toBeLessThanOrEqual(atMost(YEAR_1, RUN_MS))
  })

  for (const selected of [null, 1]) {
    test(`loaded paused, a slow stop picked, then play (selection ${selected})`, () => {
      const t = wired(0, selected)
      t.run(500)
      t.pick(MONTHS_3)
      t.run(500)
      expect(t.years()).toBe(0)
      t.pause()
      t.run(RUN_MS)
      expect(t.years()).toBeLessThanOrEqual(atMost(MONTHS_3, RUN_MS))
      expect(t.years()).toBeGreaterThan(0)
    })

  }

  test('loaded paused on a held people, play, then a slow stop before the next frame', () => {
    const t = wired(0, 1, () => HELD)
    t.run(500)
    t.pause()
    expect(t.pace.resting).toBe(true)
    t.pick(MONTHS_3)
    t.run(RUN_MS)
    expect(t.years()).toBeLessThanOrEqual(atMost(MONTHS_3, RUN_MS))
    expect(t.years()).toBeGreaterThan(0)
  })

  test('loaded paused on a held people, play: it runs no faster than the hold', () => {
    const t = wired(0, 1, () => HELD)
    t.run(500)
    t.pause()
    t.run(RUN_MS)
    expect(t.years()).toBeLessThanOrEqual(atMost(HELD, RUN_MS))
    expect(t.years()).toBeGreaterThan(0)
  })

  test('loaded paused, play before the first frame, then a slow stop', () => {
    const t = wired(0, 1)
    t.pick(MONTHS_3)
    t.pause()
    t.run(RUN_MS)
    expect(t.years()).toBeLessThanOrEqual(atMost(MONTHS_3, RUN_MS))
  })

  test('paused in mid run, a slower stop, then play', () => {
    const t = wired(YEAR_1, null)
    t.run(500)
    t.pause()
    const before = t.years()
    t.pick(MONTHS_3)
    t.pause()
    t.run(RUN_MS)
    expect(t.years() - before).toBeLessThanOrEqual(atMost(MONTHS_3, RUN_MS))
  })

  test('paused inside an ease, then play: the ease does not run on', () => {
    const t = wired(1, null)
    t.run(100)
    t.pick(MONTHS_3)
    t.run(200)
    t.pause()
    const before = t.years()
    t.run(100)
    t.pause()
    t.run(RUN_MS)
    expect(t.years() - before).toBeLessThanOrEqual(atMost(MONTHS_3, RUN_MS))
  })

  test('a pick at scale 1 runs from the first frame read', () => {
    const t = wired(1, 1)
    expect(t.pace.resting).toBe(true)
    t.frame()
    expect(t.pace.resting).toBe(false)
  })

  test('a host at rest takes a new pace at once', () => {
    const t = wired(YEAR_1, null)
    t.host.handle({ type: 'setSpeed', speed: 0 })
    t.host.handle({ type: 'setPace', scale: 0.5 })
    expect(t.host.tick(0).frame.paceScale).toBe(0.5)
  })
})
