import { describe, expect, test } from 'bun:test'
import { Leap } from '../src/story/leap/leap'
import { Pilot } from '../src/story/land/pilot/pilot'
import type { Here } from '../src/story/land/here'
import { sinkOf } from '../src/story/suit/cloak/sail'
import { landsHard, singes } from '../src/story/suit/cloak/tear'
import { windOf } from '../src/story/suit/cloak/wind'
import { Suit } from '../src/story/suit/suit'
import type { Will } from '../src/story/land/will'
import { afootOn, madeGround } from './helpers/storyAfoot'

const DT = 1 / 60
const FLAT = { height: () => 0, deep: () => 0, ground: { w: 4000, h: 4000 } } as unknown as Here
const NONE = { x: 0, y: 0 }

function flies({ pull = 264, wears = true, held = true, torn = 0, wind = NONE, air = true, push = { x: 1, y: 0 } } = {}) {
  const [leap, pilot, suit] = [new Leap(), new Pilot(), new Suit()]
  pilot.col = pilot.row = 1000
  pilot.suit = suit
  suit.air = air
  suit.wind = wind
  suit.tear(torn)
  if (wears) {
    suit.wear('cloak')
  }
  leap.pull = pull
  leap.opens = held
  leap.start(pilot, FLAT, push, 60, 73)
  let s = 0
  let fell: number | null = null
  while (fell === null && s < 60) {
    fell = leap.step(DT, push, held, pilot, FLAT, () => false)
    s += DT
  }
  return { by: pilot.col - 1000, down: pilot.row - 1000, s, fell: fell ?? 0 }
}

describe('the gust cloak', () => {
  test('with Space held he sails much farther than he leaps, and comes down softly', () => {
    const [leapt, sailed] = [flies({ wears: false }), flies()]
    expect(sailed.by).toBeGreaterThan(leapt.by * 1.7)
    expect(sailed.fell).toBeLessThan(leapt.fell / 2)
  })

  test('let go, or without air, it does nothing', () => {
    expect(flies({ held: false }).by).toBeCloseTo(flies({ held: false, wears: false }).by, 6)
    expect(flies({ air: false }).by).toBeCloseTo(flies({ wears: false }).by, 6)
  })

  test('on a light world far, on a heavy one short', () => {
    const [light, earth, heavy] = [flies({ pull: 80 }).by, flies().by, flies({ pull: 370 }).by]
    expect(light).toBeGreaterThan(earth * 2)
    expect(heavy).toBeLessThan(earth * 0.85)
  })

  test('the wind takes him along, and against it he comes less far', () => {
    expect(flies({ wind: { x: 40, y: 0 } }).by).toBeGreaterThan(flies().by + 20)
    expect(flies({ wind: { x: -40, y: 0 } }).by).toBeLessThan(flies().by - 20)
    expect(flies({ push: NONE, wind: { x: 0, y: 40 } }).down).toBeGreaterThan(10)
  })

  test('torn it holds him less, each patch holds him more, and a storm most', () => {
    const [bare, storm] = [0, 0]
    const whole = sinkOf(264, { patches: [], torn: 0, storm })
    expect(sinkOf(264, { patches: [1, 2], torn: 0, storm })).toBeLessThan(whole)
    expect(sinkOf(264, { patches: [], torn: 0.5, storm })).toBeGreaterThan(whole * 1.5)
    expect(sinkOf(264, { patches: [], torn: bare, storm: 1 })).toBeLessThan(whole * 0.5)
  })

  test('a hard landing tears it and a soft one does not', () => {
    const pilot = new Pilot()
    pilot.suit = new Suit()
    pilot.suit.wear('cloak')
    landsHard(pilot, 118)
    expect(pilot.suit.torn).toBe(0)
    landsHard(pilot, 200)
    expect(pilot.suit.torn).toBeGreaterThan(0.3)
  })

  test('what burns near him singes it, what is far does not', () => {
    const pilot = new Pilot()
    pilot.suit = new Suit()
    pilot.suit.wear('cloak')
    singes(1, pilot, [{ col: pilot.col + 60, row: pilot.row }])
    expect(pilot.suit.torn).toBe(0)
    singes(1, pilot, [{ col: pilot.col + 10, row: pilot.row }])
    expect(pilot.suit.torn).toBeGreaterThan(0.1)
  })

  test('each ground has its wind, and a storm is more of it', () => {
    const v = (storm: number, spot = 5) => Math.hypot(...(Object.values(windOf(spot, 30, storm)) as [number, number]))
    expect(v(1)).toBeCloseTo(v(0) * 3, 6)
    expect(windOf(5, 30, 0)).not.toEqual(windOf(6, 30, 0))
  })
})

/* On flat land with air, in his cloak, `hand` cells to the right of him the pointer. */
function inCloak() {
  const s = afootOn({ ...madeGround(() => ({})), airless: false }, { col: 260, row: 200 })
  const { suit } = s.works.hands.gear
  s.works.bench.yard = { ...s.works.bench.yard, key: { sysId: 1, slot: 0, moon: -1, spot: 5 } }
  suit.wear('cloak')
  const step = (will: Partial<Will> = {}): void => {
    s.works.hands.rest(DT)
    s.step(will)
  }
  const run = (sec: number, will: Partial<Will> = {}): void => {
    for (let k = 0; k < sec / DT; k++) {
      step(will)
    }
  }
  run(0.2)
  /* Whether it was open at any time in so many seconds. */
  const opens = (sec: number, will: Partial<Will> = {}): boolean => {
    let open = false
    for (let k = 0; k < sec / DT; k++) {
      step(will)
      open ||= suit.spread
    }
    return open
  }
  return { ...s, step, run, suit, opens }
}

describe('what opens it', () => {
  test('an ordinary leap, however long Space is held, stays one', () => {
    const s = inCloak()
    s.step({ act: true, rest: true })
    expect(s.pilot.aloft).toBe(true)
    expect(s.opens(0.75, { rest: true })).toBe(false)
  })

  test('Space again in the air opens it while it is held, and let go it closes', () => {
    const s = inCloak()
    s.step({ act: true, rest: true })
    s.run(0.2)
    s.step({ act: true, rest: true })
    expect(s.opens(0.45, { rest: true })).toBe(true)
    expect([s.suit.spread, s.pilot.aloft]).toEqual([true, true])
    s.run(0.35)
    expect(s.suit.spread).toBe(false)
  })

  test('that press is no leap after this one', () => {
    const s = inCloak()
    s.step({ act: true, rest: true })
    s.run(0.2)
    s.step({ act: true, rest: true })
    for (let k = 0; k < 900 && s.pilot.aloft; k++) {
      s.step({ rest: true })
    }
    expect(s.pilot.aloft).toBe(false)
    s.run(0.5, { rest: true })
    expect(s.pilot.aloft).toBe(false)
  })

  test('a leap by the mouse opens it with a second click, held, and the pointer leads him', () => {
    const s = inCloak()
    const { input, pilot, here } = s
    const point = (off: number): void => void Object.assign(input, { mx: here.x(pilot.col) + off, my: here.y(pilot.row, pilot.col) })
    point(0)
    Object.assign(input, { held: true, my: input.my - 8 })
    s.step({ click: { x: input.mx, y: input.my } })
    point(50)
    s.run(0.15)
    input.held = false
    s.step()
    expect(pilot.aloft).toBe(true)
    expect(s.opens(0.2)).toBe(false)
    input.held = true
    s.step({ click: { x: input.mx, y: input.my } })
    const from = pilot.col
    let open = false
    for (let k = 0; k < 50; k++) {
      point(60)
      s.step()
      open ||= s.suit.spread
    }
    expect([open, pilot.aloft]).toEqual([true, true])
    expect(pilot.col).toBeGreaterThan(from + 15)
    input.held = false
    s.run(0.35)
    expect(s.suit.spread).toBe(false)
  })
})
