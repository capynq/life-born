import { describe, expect, test } from 'bun:test'
import { HudPhase, type HudPhaseDeps } from '../src/app/phases/hudPhase'
import { ViewPhase, type ViewPhaseDeps } from '../src/app/phases/viewPhase'
import { TickContext } from '../src/app/tickContext'
import { EMPTY_VIEW } from '../src/app/frameIntake'
import { GAME_SIM } from '../src/config'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { fineAgeText } from '../src/ui/timeScale'
import type { FrameData } from '../src/worker/protocol'

const SAVES = [
  { name: 'settled war', step: 66049, worldYear: 6_115_711_688, shown: 'Age 6,115,711,688 yr' },
  { name: 'city age', step: 175744, worldYear: 16_272_662_856, shown: 'Age 16,272,662,856 yr' },
]
const SLOW_YEARS_A_SECOND = 10

function frameAt(step: number, worldYear: number, speed: number, paceScale: number): FrameData {
  return { epochTime: step * GAME_SIM.dt, worldYear, speed, paceScale, effectiveSpeed: speed * paceScale, period: 0, epoch: 'cosmos' } as FrameData
}

function stub<T>(over: object): T {
  const target = (() => undefined) as unknown as Record<string | symbol, unknown>
  Object.assign(target, over)
  const any: unknown = new Proxy(target, {
    get: (t, key) => (key in over ? t[key] : key === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
  })
  return any as T
}

function page() {
  const clock = { paused: true, rate: 0, fineAge: undefined as number | undefined }
  const view = new ViewPhase(stub<ViewPhaseDeps>({
    intake: { render: (frame: FrameData) => ({ view: EMPTY_VIEW, epochTime: frame.epochTime, alpha: 1 }), pairs: { step() {} }, noteDrawn() {} },
    impacts: { slow: { takeCut: () => false } },
  }))
  const hud = new HudPhase(stub<HudPhaseDeps>({
    hud: { update: (info: { fineYears?: number }) => (clock.fineAge = info.fineYears) },
    speed: { get paused() { return clock.paused }, effective: SLOW_YEARS_A_SECOND / YEARS_PER_GAME_SECOND, canSlower: true, canFaster: true },
    pace: { get rate() { return clock.rate } },
    lag: { update: () => ({ lagging: false }) },
    galaxies: { list: [] },
    feed: { unread: 0, isOpen: false, log: { entries: [] } },
    milestones: { takePulse: () => null, notify() {} },
    lifeWatch: { book: { tally: () => ({ worlds: 0, ice: 0, minds: 0 }) } },
  }))
  const c = new TickContext()
  const tick = (frame: FrameData, at: number): string => {
    c.at = at
    c.frame = frame
    view.build(c)
    hud.update(c)
    return fineAgeText(clock.fineAge as number, SLOW_YEARS_A_SECOND)
  }
  return { clock, tick }
}

describe('the fine age and the world year', () => {
  for (const save of SAVES) {
    test(`agree on a ${save.name} save that comes back paused, and on unpausing`, () => {
      const { clock, tick } = page()
      expect(tick(frameAt(save.step, save.worldYear, 0, 1), 0)).toBe(save.shown)
      clock.paused = false
      clock.rate = SLOW_YEARS_A_SECOND / YEARS_PER_GAME_SECOND
      const slow = clock.rate / 0.25
      expect(tick(frameAt(save.step, save.worldYear, 0.25, slow), 33)).toBe(save.shown)
      expect(tick(frameAt(save.step, save.worldYear + 1, 0.25, slow), 66)).toBe(fineAgeText(save.worldYear + 1, SLOW_YEARS_A_SECOND))
    })
  }

  test('stands still for a guess that ran ahead as the clock slowed, and follows a longer way back', () => {
    const { clock, tick } = page()
    clock.paused = false
    clock.rate = SLOW_YEARS_A_SECOND / YEARS_PER_GAME_SECOND
    const at = (year: number, ms: number): string => tick(frameAt(1000, year, 0.25, clock.rate / 0.25), ms)
    const year = 92_000_000
    expect(at(year, 0)).toBe(fineAgeText(year, SLOW_YEARS_A_SECOND))
    expect(at(year - 43, 33)).toBe(fineAgeText(year, SLOW_YEARS_A_SECOND))
    expect(at(year + 1, 66)).toBe(fineAgeText(year + 1, SLOW_YEARS_A_SECOND))
    expect(at(year - 500, 99)).toBe(fineAgeText(year - 500, SLOW_YEARS_A_SECOND))
  })
})
