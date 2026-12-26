import { describe, expect, test } from 'bun:test'
import { boards } from '../src/story/hands/press/reach'
import { Seam } from '../src/story/hands/weld/seam'
import type { Place } from '../src/story/hands/hullSpots'
import { afootOn, madeGround } from './helpers/storyAfoot'

const LAND = madeGround(() => ({}))
/* All round her, in cells from her middle. */
const ROUND: readonly (readonly [string, number, number])[] = [['behind', 0, -20], ['behind left', -20, -16], ['behind right', 20, -16], ['left', -34, 2], ['right', 34, 2], ['before', 0, 40], ['far behind', 6, -60]]
/* Where he stands when he has just stepped out, and a few steps to either side of it. */
const LADDER_FOOT: readonly (readonly [string, number, number])[] = [['stepped out', 2, 22], ['left of it', -14, 17], ['right of it', 14, 17]]
const PARTS: readonly Place[] = ['fins', 'engine', 'window', 'legs']

function by(at: readonly [string, number, number], open: Place | null) {
  const s = afootOn(LAND, { col: 0, row: 0 }, false)
  s.pilot.put({ col: s.ship.col + at[1], row: s.ship.row + at[2] }, null)
  if (open !== null) {
    s.works.hands.spots.seams.push(new Seam(open, { kind: 'iron', shape: 2, id: -1 }))
  }
  s.run(0.3)
  return s
}

/* He pushes the key that points most at her, and another only when he is level with her that way. */
function walksAt(s: ReturnType<typeof by>): boolean {
  let will = { x: 0, y: 0 }
  for (let k = 0; k < 90; k++) {
    const x = s.ship.col - s.pilot.col
    const y = s.ship.row - s.pilot.row
    if (x * will.x + y * will.y < 4) {
      will = Math.abs(x) > Math.abs(y) ? { x: Math.sign(x), y: 0 } : { x: 0, y: Math.sign(y) }
    }
    if (s.run(0.1, will)) {
      return true
    }
  }
  return false
}

const press = (s: ReturnType<typeof by>, held: number): boolean => {
  Object.assign(s.input, { took: (code: string) => code === 'KeyE', down: (code: string) => (code === 'KeyE' ? 1 : 0) })
  const once = s.step()
  Object.assign(s.input, { took: () => false })
  const then = s.run(held)
  Object.assign(s.input, { down: () => 0 })
  return once || then || s.run(9)
}

/* A short click on her side, seen in the picture. */
const clicks = (s: ReturnType<typeof by>): boolean => {
  const { here, ship } = s
  const at = { x: here.x(ship.col), y: here.y(ship.row, ship.col) - 12 }
  s.over.ship = true
  Object.assign(s.input, { mx: at.x, my: at.y })
  return s.step({ click: at }) || s.run(9)
}

describe('the way back into her', () => {
  for (const at of ROUND) {
    test(`from ${at[0]}: a click on her`, () => {
      expect([null, ...PARTS].map((k) => [k, clicks(by(at, k))])).toEqual([null, ...PARTS].map((k) => [k, true]))
    })
    test(`from ${at[0]}: walking at her, with and without an open seam`, () => {
      expect([null, ...PARTS].map((k) => [k, walksAt(by(at, k))])).toEqual([null, ...PARTS].map((k) => [k, true]))
    })
    test(`from ${at[0]}: a tap of the key leaves him where he is`, () => {
      expect([null, ...PARTS].map((k) => [k, press(by(at, k), 0.05)])).toEqual([null, ...PARTS].map((k) => [k, false]))
    })
  }
  for (const at of LADDER_FOOT) {
    test(`by the ladder, ${at[0]}: a tap of the key`, () => {
      expect([null, ...PARTS].map((k) => [k, press(by(at, k), 0.05)])).toEqual([null, ...PARTS].map((k) => [k, true]))
    })
  }
})

/* Two seams are open; the key goes down on him wherever he is, and stays down. */
const holds = (s: ReturnType<typeof by>, seconds: number): void => {
  Object.assign(s.input, { took: (code: string) => code === 'KeyF', down: (code: string) => (code === 'KeyF' ? 1 : 0) })
  s.step()
  Object.assign(s.input, { took: () => false })
  s.run(seconds)
}

describe('the key held with a part set and not welded', () => {
  for (const at of ROUND) {
    test(`from ${at[0]}: leads him to the seam, and he welds`, () => {
      const [seam, left] = [() => s.works.hands.spots.seams[0]?.left ?? 0, PARTS.map(() => 0)]
      let s = by(at, 'engine')
      PARTS.forEach((k, n) => {
        s = by(at, k)
        const whole = seam()
        holds(s, 7)
        left[n] = seam() / whole
      })
      expect(left.every((k) => k < 1)).toBe(true)
    })
  }
  test('far from her, with nothing for it, shakes his head', () => {
    const s = by(['far', 300, 40], null)
    holds(s, 0.3)
    expect(s.pilot.nay).toBeGreaterThan(0)
  })
  test('another key on the way home leads him elsewhere', () => {
    const s = by(['before', 0, 26], 'engine')
    Object.assign(s.input, { took: (code: string) => code === 'KeyE' })
    s.step()
    Object.assign(s.input, { took: () => false })
    s.run(0.1)
    const from = s.pilot.row
    s.run(1.5, { x: 0, y: 1 })
    expect(s.pilot.row).toBeGreaterThan(from)
  })
})

describe('the key held with two parts set and not welded', () => {
  for (const at of ROUND) {
    test(`from ${at[0]}: he welds the one it led him to`, () => {
      const idle = PARTS.flatMap((a, n) => PARTS.slice(n + 1).map((b) => [a, b] as const)).filter(([a, b]) => {
        const s = by(at, a)
        s.works.hands.spots.seams.push(new Seam(b, { kind: 'iron', shape: 2, id: -1 }))
        const left = () => s.works.hands.spots.seams.reduce((n, k) => n + k.left, 0)
        const whole = left()
        holds(s, 7)
        return !(left() < whole)
      })
      expect(idle).toEqual([])
    })
  }
})

/* He walks on straight, keys as they are; true if that takes him aboard. */
const goes = (dx: number, dy: number, will: { x: number; y: number }, held: 'iron' | 'gleam' | null = null, open: Place | null = null): boolean => {
  const s = by(['', dx, dy], open)
  if (held !== null) {
    s.works.hands.held.raise({ kind: held, shape: 2, id: -1 }, s.pilot.col, s.pilot.row - 12)
    s.run(0.3)
  }
  return s.run(4, will)
}

/* Past her or into her, `off` cells to one side of her middle, as he walks: a row is three quarters of a column. */
const FLAT = 0.75
const SIDE = Math.SQRT1_2
const straight = (off: number): boolean[] => [-off, off].flatMap((k) => [goes(-60, k * FLAT, { x: 1, y: 0 }), goes(60, k * FLAT, { x: -1, y: 0 }), goes(k, 60, { x: 0, y: -1 }), goes(k, -60, { x: 0, y: 1 })])
const aslant = (off: number): boolean[] => [-off, off].map((k) => goes((k - 50) * SIDE, (k + 50) * SIDE * FLAT, { x: SIDE, y: -SIDE }))

describe('walking at her hull', () => {
  for (const off of [0, 6, 9, 11, 13]) {
    test(`met ${off} cells off her middle, from any side, he boards`, () => {
      expect([...straight(off), ...aslant(off)].map((k, n) => (k ? null : n)).filter((n) => n !== null)).toEqual([])
    })
  }
  test('walking past along her side does not board', () => {
    expect([16, 17, 19].flatMap(straight).filter(Boolean)).toEqual([])
  })
  test('with a plate an open part of hers waits for, he does not; with a load for the hold he does', () => {
    const at = [[0, 45, { x: 0, y: -1 }], [45, 6, { x: -1, y: 0 }]] as const
    expect(at.map(([x, y, will]) => goes(x, y, will, 'iron'))).toEqual([false, false])
    expect(at.map(([x, y, will]) => goes(x, y, will, 'gleam'))).toEqual([true, true])
  })
})

const tap = (s: ReturnType<typeof by>, will: { x: number; y: number }): void => {
  Object.assign(s.input, { took: (code: string) => code === 'KeyE', down: (code: string) => (code === 'KeyE' ? 1 : 0) })
  s.step(will)
  Object.assign(s.input, { took: () => false, down: () => 0 })
}

describe('the key tapped while he walks', () => {
  test('by her ladder takes him home from beside an open seam too', () => {
    for (const will of [{ x: 0, y: 0 }, { x: -1, y: 0 }]) {
      const s = by(['left', -10, 24], 'engine')
      Object.assign(s.input, { took: (code: string) => code === 'KeyE', down: (code: string) => (code === 'KeyE' ? 1 : 0) })
      s.step(will)
      Object.assign(s.input, { took: () => false })
      s.step(will)
      s.step(will)
      Object.assign(s.input, { down: () => 0 })
      s.step(will)
      expect(s.run(0.3, will) || s.run(9)).toBe(true)
    }
  })

  test('takes him home, and the walk key still held does not stop that', () => {
    const at = [[0, 27, { x: 0, y: -1 }], [12, 20, { x: 1, y: 0 }], [-12, 20, { x: -1, y: 0 }]] as const
    expect(
      at.map(([x, y, will]) => {
        const s = by(['', x, y], null)
        tap(s, will)
        return s.run(0.4, will) || s.run(9)
      }),
    ).toEqual([true, true, true])
  })
  test('the walk key pressed anew leads him elsewhere', () => {
    const s = by(['', 12, 20], null)
    tap(s, { x: 1, y: 0 })
    s.run(0.2)
    const from = s.pilot.col
    expect(s.run(2, { x: 1, y: 0 })).toBe(false)
    expect(s.pilot.col).toBeGreaterThan(from)
  })
})

describe('the hand\'s key by her hatch', () => {
  test('beside one who lives here nothing of hers is ringed, and he stays', () => {
    const s = by(['before', 0, 26], null)
    s.works.bench.folk.beside = () => true
    tap(s, { x: 0, y: 0 })
    expect(s.works.hands.ringed).toBeNull()
    expect(boards(s.works.hands)).toBe(false)
    expect(s.run(9)).toBe(false)
  })
  test('is told of just where it takes him aboard, and with a load in his arms nowhere', () => {
    const told = (at: readonly [string, number, number]): boolean => boards(by(at, null).works.hands)
    expect([...LADDER_FOOT, ...ROUND].map(told)).toEqual([...LADDER_FOOT.map(() => true), ...ROUND.map(() => false)])
    const s = by(['', 2, 22], null)
    s.works.hands.held.raise({ kind: 'gleam', shape: 2, id: -1 }, s.pilot.col, s.pilot.row - 12)
    expect(boards(s.works.hands)).toBe(false)
  })
  test('what only gear answers is the tool\'s business: he goes in', () => {
    const s = by(['before', 0, 26], null)
    s.works.hands.pickAt = () => ({ target: { near: () => false }, use: { piece: 'glove' } }) as never
    tap(s, { x: 0, y: 0 })
    expect(s.run(9)).toBe(true)
  })
})
