import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Hoop } from '../src/story/station/ball/hoop'
import { paintHoop } from '../src/story/station/ball/paintBall'
import { HullCues } from '../src/story/station/hullCues'
import { BALL, HOOP, THROW } from '../src/story/station/ball/ball.constants'
import { fits, floats } from '../src/story/station/ball/bounds'
import { CUPS } from '../src/story/station/ball/knocks'
import { PLACES } from '../src/story/station/within/places.constants'
import { LEAK, SWITCHES } from '../src/story/station/within/deeds/deeds.constants'
import { onYard, type OnYard } from './helpers/yardRig'

const STEP = 1 / 60

const inside = (x: number, calm = false): OnYard => {
  const r = onYard(0.4, calm)
  r.go(18, ['KeyD'], () => r.scene.walker.body.x > 110)
  r.scene.walker.put(x, 44)
  r.go(3, [], () => r.yard.home.lives)
  expect(r.yard.home.lives).toBe(true)
  return r
}

const lies = (r: OnYard, x: number, y: number): OnYard['yard']['home']['deeds']['ball'] => {
  const { ball } = r.yard.home.deeds
  ball.game.lets()
  Object.assign(ball, { x, y, vx: 0, vy: 0 })
  return ball
}

const press = (r: OnYard, code: string): void => {
  r.go(1 / 120)
  r.go(1 / 120, [code])
  r.go(1 / 120)
}

/* Any number between two, always the same for the same one. */
const any = (n: number, a: number, b: number): number => a + (((Math.sin(n * 91.7) * 43758.5) % 1) + 1) % 1 * (b - a)

describe('the ball of the house', () => {
  test('E takes it, F throws it to where the pointer is, and it comes down there', () => {
    const r = inside(100)
    const ball = lies(r, 108, 38)
    press(r, 'KeyE')
    expect(ball.his).toBe(true)
    r.hand(40, 20)
    r.go(0.1)
    press(r, 'KeyF')
    expect(ball.his).toBe(false)
    expect(ball.vx).toBeLessThan(0)
    let near = Infinity
    r.go(THROW.longest + 0.2, [], () => {
      near = Math.min(near, Math.hypot(ball.x - 40, ball.y - 20))
      return false
    })
    expect(near).toBeLessThan(6)
  })

  test('the button takes it and throws it, and the press that takes it does not throw it', () => {
    const r = inside(100)
    const ball = lies(r, 108, 38)
    r.hand(ball.x, ball.y, true)
    r.go(0.05)
    r.hand(ball.x, ball.y, false)
    r.go(0.1)
    expect(ball.his).toBe(true)
    r.hand(150, 0, false)
    r.go(0.1)
    expect(ball.his).toBe(true)
    r.hand(150, 0, true)
    r.go(0.05)
    expect(ball.his).toBe(false)
    expect(ball.vx).toBeGreaterThan(0)
  })

  test('with it in his hand E lays it down by a lamp too, and leaves the lamp alone', () => {
    const r = inside(SWITCHES[0].x)
    r.yard.home.deeds.ball.take()
    r.go(0.1)
    expect(r.scene.errands.reach).toBe('drop')
    const lamps = [...r.yard.home.deeds.kept.out]
    press(r, 'KeyE')
    expect(r.yard.home.holds).toBe(false)
    expect(r.yard.home.deeds.kept.out).toEqual(lamps)
  })

  test('by the pipe one F throws it and does no more; the next one is the flame', () => {
    const r = inside(LEAK.x)
    const { home: { deeds } } = r.yard
    deeds.ball.take()
    r.go(0.1)
    r.go(0.5, ['KeyF'])
    expect(r.yard.home.holds).toBe(false)
    expect(deeds.shut).toBe(0)
    r.go(0.1)
    r.go(0.5, ['KeyF'])
    expect(deeds.shut).toBeGreaterThan(0)
  })

  test('E with nothing else at hand lays it down, and the key that throws it stands beside it', () => {
    const r = inside(100)
    const ball = lies(r, 108, 38)
    press(r, 'KeyE')
    expect(ball.his).toBe(true)
    r.go(4, ['KeyA'], () => r.yard.near(r.scene.walker.middle)?.job === 'drop')
    expect(new HullCues(r.scene).all().some((k) => k.act === 'fling' && k.stays === true)).toBe(true)
    press(r, 'KeyE')
    expect(ball.his).toBe(false)
  })

  test('however it is thrown, it never leaves the rooms, and it comes to rest where he can reach it', () => {
    for (const calm of [false, true]) {
      const { ball } = inside(100, calm).yard.home.deeds
      for (let n = 0; n < 60; n++) {
        ball.barred = n % 3 === 0
        if (!fits(ball.x, ball.y, BALL.r, ball.barred)) {
          Object.assign(ball, { x: 100, y: 30 })
        }
        ball.goes(any(n, -400, 400), any(n + 500, -400, 400))
        for (let k = 0; k < 400; k++) {
          ball.step(k % 7 === 0 ? 0.05 : STEP, null)
          expect(fits(ball.x, ball.y, BALL.r - 0.01, ball.barred)).toBe(true)
        }
      }
      ball.barred = false
      Object.assign(ball, { x: 150, y: 0 })
      ball.goes(-20, 0)
      for (let k = 0; k < 60 * 30; k++) {
        ball.step(STEP, null)
      }
      expect(floats(ball.x)).toBe(false)
      expect(ball.y).toBeGreaterThan(20)
      expect(Math.hypot(ball.vx, ball.vy)).toBeLessThan(BALL.still)
    }
  })

  test('through the hoop it is a joy, once for each time', () => {
    const { ball } = inside(100).yard.home.deeds
    ball.barred = false
    Object.assign(ball, { x: HOOP.x, y: HOOP.y + 24 })
    ball.goes(0, -60)
    for (let k = 0; k < 40; k++) {
      ball.step(STEP, null)
    }
    expect(ball.hoop.goals).toBe(1)
    expect(ball.hoop.up).toBe(true)
  })

  test('a throw at the hoop nobody takes before it is through', () => {
    const r = inside(197)
    const ball = lies(r, 204, 38)
    r.go(4, [], () => r.yard.home.folk.all.some((q) => q.act === 'play' && q.there))
    for (const y of [-20, -50, -64]) {
      const { goals } = ball.hoop
      ball.take()
      Object.assign(ball, { x: 200, y: 38 })
      r.yard.home.folk.all.filter((q) => q.act === 'play').forEach((q) => Object.assign(q, { x: 198, y }))
      ball.throwTo({ x: HOOP.x, y: HOOP.y - 12 })
      r.go(1.4)
      expect(ball.hoop.goals).toBeGreaterThan(goals)
    }
  })

  test('the one in the well dives for it, and throws it back, harder each time', () => {
    const r = inside(208)
    const ball = lies(r, 208, 10)
    const hard: number[] = []
    let had = false
    for (let round = 0; round < 3; round++) {
      r.scene.walker.put(208, 40)
      ball.take()
      ball.throwTo({ x: 208, y: -60 })
      had = false
      for (let k = 0; k < 60 * 14 && hard.length <= round; k++) {
        r.go(STEP)
        had ||= ball.game.has !== null
        if (had && ball.game.has === null) {
          hard.push(Math.hypot(ball.vx, ball.vy))
        }
      }
    }
    expect(hard).toHaveLength(3)
    expect(hard[1]).toBeGreaterThan(hard[0])
    expect(hard[2]).toBeGreaterThan(hard[1])
  })

  test('a cup falls to it, a lamp swings, he is not hurt, and the cup stands there again when he comes back', () => {
    const { ball } = inside(100).yard.home.deeds
    Object.assign(ball, { x: CUPS[0] - 14, y: PLACES.table.y - 5 })
    ball.goes(120, 0)
    for (let k = 0; k < 20; k++) {
      ball.step(STEP, null)
    }
    expect(ball.knocks.cups[0].off).toBe(true)
    ball.knocks.tidy()
    expect(ball.knocks.cups.every((c) => !c.off)).toBe(true)
  })
})

test('the hoop hangs there before anything went through it', () => {
  const s = new Screen()
  s.size(300, 200, false)
  const before = s.px32.slice()
  paintHoop(s, 0, 110, new Hoop(), true, false)
  expect(s.px32.some((k, n) => k !== before[n])).toBe(true)
})
