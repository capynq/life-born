import { describe, expect, test } from 'bun:test'
import { ImpactSlow } from '../src/app/impactSlow'
import { SPEED_LADDER, snapToRung } from '../src/speedLadder'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { SpeedControl } from '../src/ui/speed'

const WATCH_RATE = snapToRung(1 / YEARS_PER_GAME_SECOND)

function rig(pick: number, flags: { watching?: boolean; busy?: boolean } = {}): { speed: SpeedControl; slow: ImpactSlow; syncs: () => number } {
  const speed = new SpeedControl(pick)
  let syncs = 0
  const slow = new ImpactSlow({ speed, sync: () => syncs++, watching: () => flags.watching === true, busy: () => flags.busy === true })
  return { speed, slow, syncs: () => syncs }
}

describe('the one automatic slow-down (LB-129 S3)', () => {
  test('the watch rate is exactly the 1 yr/s stop of the ladder', () => {
    expect(SPEED_LADDER).toContain(WATCH_RATE)
    expect(WATCH_RATE * YEARS_PER_GAME_SECOND).toBeCloseTo(1, 12)
  })

  test('a fast pick is lowered to the watch stop once, then the worker is let go', () => {
    const { speed, slow, syncs } = rig(8)
    slow.step('1|0', -1)
    expect(slow.armed).toBe(true)
    slow.step('1|0', 77)
    expect(speed.effective).toBe(WATCH_RATE)
    expect(syncs()).toBe(1)
    expect(slow.armed).toBe(false)
  })

  test('an already slow pick is untouched, and the hold still disarms', () => {
    const slowPick = SPEED_LADDER[0]
    const { speed, slow, syncs } = rig(slowPick)
    const picks = speed.pickCount
    slow.step('1|0', 5)
    expect(speed.effective).toBe(slowPick)
    expect(speed.pickCount).toBe(picks)
    expect(syncs()).toBe(0)
    expect(slow.armed).toBe(false)
  })

  test('a second hit on the same selection does not slow again; a pick the player makes stays theirs', () => {
    const { speed, slow } = rig(8)
    slow.step('1|0', -1)
    slow.step('1|0', 5)
    speed.setRate(16)
    slow.step('1|0', 6)
    expect(speed.effective).toBe(16)
    expect(slow.armed).toBe(false)
  })

  test('a new selection arms it again', () => {
    const { speed, slow } = rig(8)
    slow.step('1|0', -1)
    slow.step('1|0', 5)
    speed.setRate(16)
    slow.step('1|1', -1)
    expect(slow.armed).toBe(true)
    slow.step('1|1', 9)
    expect(speed.effective).toBe(WATCH_RATE)
  })

  test('nothing is selected, or watch mode, the opening, the tour or a finale runs: it is not armed and does nothing', () => {
    const none = rig(8)
    none.slow.step(null, 5)
    expect(none.slow.armed).toBe(false)
    expect(none.speed.effective).toBe(8)
    const watching = rig(8, { watching: true })
    watching.slow.step('1|0', 5)
    expect(watching.slow.armed).toBe(false)
    expect(watching.speed.effective).toBe(8)
    const busy = rig(8, { busy: true })
    busy.slow.step('1|0', 5)
    expect(busy.speed.effective).toBe(8)
  })

  test('a locked speed control cannot be lowered, and the worker is still let go', () => {
    const { speed, slow } = rig(8)
    speed.halt()
    slow.step('1|0', -1)
    slow.step('1|0', 5)
    expect(slow.armed).toBe(false)
  })

  test('lowering the pick asks the visual clock for one cut; an already slow pick asks for none', () => {
    const { slow } = rig(8)
    expect(slow.takeCut()).toBe(false)
    slow.step('1|0', 7)
    expect(slow.takeCut()).toBe(true)
    expect(slow.takeCut()).toBe(false)
    const low = rig(SPEED_LADDER[0])
    low.slow.step('1|0', 7)
    expect(low.slow.takeCut()).toBe(false)
  })
})
