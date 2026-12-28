import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Hurts } from '../src/story/hurt/hurts'
import { MARK, MOMENT } from '../src/story/hurt/hurt.constants'
import { SIGNS } from '../src/story/hints/hints.constants'
import type { Tells } from '../src/story/land/pilot/pilot'
import type { Aims } from '../src/story/wish/aims'
import type { Wishing } from '../src/story/wish/wish'
import { BEAT, GLAD, SMALL, THINKS } from '../src/story/wish/wish.constants'
import { answerGround, openPage, storyAt, wakeStory } from './helpers/storyPage'
import { firstStar, openAge600 } from './helpers/storyStar'

const { frame } = openAge600()
let page: ReturnType<typeof openPage>
beforeEach(() => void (page = openPage()))
afterEach(() => page.leave())

/* He has just climbed out on his first ground, his hands free. */
function landed() {
  const s = wakeStory(frame, 7, storyAt(firstStar(frame, 7)))
  s.step(5)
  const { stay } = s.journey
  if (stay === null) {
    throw new Error('she did not come to her star')
  }
  const { landings, scene } = stay
  const { ship, system } = scene.flight
  const w = scene.beacon?.to ?? system.worlds[0]
  Object.assign(ship, { x: w.x + w.r, y: w.y, vx: w.vx, vy: w.vy })
  ship.feel(system)
  s.step(0.1)
  s.lore.did('land')
  landings.begin(w, 0, 0)
  answerGround()
  s.step(8)
  const { land } = landings
  const { pilot } = land.afoot
  const wish = Reflect.get(Reflect.get(Reflect.get(landings, 'told') as object, 'aims') as Aims, 'wish') as Wishing
  const until = (is: () => boolean, most = 30): boolean => {
    for (let t = 0; t < most && !is(); t += 0.05) {
      s.step(0.05)
    }
    return is()
  }
  /* What his hand said while his thought stood there. */
  const says = (): Tells | null => {
    let told: Tells | null = null
    until(() => wish.thinking)
    until(() => {
      told ??= pilot.telling > 0.9 ? pilot.tells : null
      return !wish.thinking
    })
    return told
  }
  return { ...s, land, pilot, wish, until, says, hurts: scene.flight.needs.hurts as Hurts }
}

test('he pats her where she is hurt, takes himself by the throat for air, and looks out for what is far', () => {
  const s = landed()
  expect([s.says(), s.wish.id, s.pilot.left]).toEqual(['pat', 'mend', s.land.ship.col < s.pilot.col])
  s.needs.air = 0.01
  s.until(() => s.wish.id === 'air')
  expect(s.says()).toBe('throat')
  s.needs.air = 1
  for (const k of Object.keys(s.needs.parts) as (keyof typeof s.needs.parts)[]) {
    s.needs.parts[k] = 1
  }
  Object.assign(s.pilot, { col: s.land.ship.col + 90 })
  s.land.hunters.evening.hour = 'night'
  s.until(() => s.wish.id === 'dusk')
  expect([s.says(), s.pilot.left]).toEqual(['sight', true])
}, 60000)

test('he jumps for joy, a little, and stands on the ground again', () => {
  const s = landed()
  s.says()
  s.needs.air = 0.01
  s.until(() => s.wish.id === 'air')
  s.says()
  s.needs.air = 1
  let high = 0
  s.until(() => {
    high = Math.max(high, s.pilot.hop)
    return !s.wish.glad && high > 0
  }, GLAD + BEAT + 3)
  expect(high).toBeGreaterThan(2)
  expect(high).toBeLessThan(16)
  expect(s.pilot.hop).toBe(0)
}, 60000)

test('a wound is thought of as soon as one has seen it, over what he wished for; one that goes by itself is not', () => {
  const s = landed()
  s.says()
  s.hurts.struck('fall', MARK.small / 2)
  s.step(1)
  expect(s.wish.id).toBe('mend')
  s.hurts.since = 100
  s.hurts.struck('fall', MARK.small + 0.2)
  s.step(MOMENT.told - 0.6)
  expect([s.wish.id, s.wish.waiting, s.wish.thinking]).toEqual(['wound', 'mend', false])
  expect(s.until(() => s.wish.thinking, 2)).toBe(true)
  s.step(THINKS.s + 0.5)
  s.hurts.mend()
  s.step(GLAD + BEAT + 1)
  expect([s.wish.id, s.wish.waiting, s.wish.thinking]).toEqual(['mend', null, false])
}, 60000)

test('every wish has a mark for the edge of the picture', () => {
  for (const mark of Object.values(SMALL)) {
    expect('sign' in mark ? SIGNS[mark.sign].rows.length : 1).toBeGreaterThan(0)
  }
})
