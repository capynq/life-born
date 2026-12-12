import { describe, expect, test } from 'bun:test'
import { CivBook, type CivInfo } from '../src/app/civBook'
import { CivHold } from '../src/app/civHold'
import { PaceControl } from '../src/app/paceControl'
import { ResumeGate } from '../src/app/resumeGate'
import { RESUME_GATE } from '../src/app/resumeGate.constants'
import { CARRIER_SPEED, SPEED_LADDER, stopOfYears, wireOf } from '../src/speedLadder'
import { STAGE } from '../src/systems/civ/config'
import { SpeedControl } from '../src/ui/speed'
import type { FrameData } from '../src/worker/protocol'

/* A save made under the civ hold resumes under it: the worker stays at rest until the page has put the selection back and the hold has decided (LB-133, finding 2). */

const SEED = 7
const HOST = 501
const SLOT = 2
const CITY_PICK = 1
const HELD = SPEED_LADDER[stopOfYears(10)]

function civ(over: Partial<CivInfo> = {}): CivInfo {
  return { id: 3, parent: -1, homeHost: HOST, slot: SLOT, capitalSys: -1, galaxy: 0, stage: STAGE.worldwide, stageYear: 1_000_000, born: 0, lights: 0, peak: 0, tpMask: 0, flags: 0, pattern: -1, patternStart: 0, K: 0.5, P: 0.5, cover: 0.2, seatHost: HOST, seatSlot: SLOT, lostHost: -1, lostSlot: -1, lostAt: -1, ring: 0, ...over }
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
    expect(t.gate.closed(true, 1e-9)).toBe(false)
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
    t.frame.paceScale = wireOf(HELD).scale * 1.01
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

  test('once open it stays open when a hold comes later', () => {
    const t = boot(true, false)
    t.firstFrame()
    t.tick()
    expect(t.pace.resting).toBe(false)
    t.state.latest = { ...t.frame, paceScale: 1 } as FrameData
    expect(t.gate.closed(true, 1e-6)).toBe(false)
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
