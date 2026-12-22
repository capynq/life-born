import { afterEach, describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { feedLevel, lambdaOfLevel, RemnantBook, type HoleSource } from '../src/render/remnantBook'
import { NEUTRON_PARTS, type NeutronFacts } from '../src/render/remnantLook'
import { setTwinkleStill } from '../src/render/stars'

const QUIET: HoleSource = { lambda: 0, jet: false, wind: false, axis: -1 }
const PULSAR: NeutronFacts = { mass: 4.2, age: 30, progenitor: 30, pulsar: true, beam: 1, periodS: 0.2, sense: 1 }
const TICK = 1 / 60

const torn = (holeId: number, time: number, angle = 0.7, tidal = true): SimEvent => ({ type: 'blackHoleCapture', time, holeId, starId: 9, x: 0, y: 0, mass: 3, tidal, angle }) as SimEvent
const blew = (id: number, time: number): SimEvent => ({ type: 'blackHoleJet', time, id, x: 0, y: 0, angle: 0, mass: 1 }) as SimEvent

describe('a hole changes smoothly', () => {
  test('a first look is its facts at once; a jump in them is followed in small steps and reached', () => {
    const book = new RemnantBook()
    expect(book.hole(1, QUIET, 10).lambda).toBe(0)
    let last = { ...book.hole(1, QUIET, 10) }
    let t = 10
    for (let k = 0; k < 900; k++) {
      t += TICK
      const now = { ...book.hole(1, { lambda: 0.5, jet: true, wind: true, axis: -1 }, t) }
      expect(Math.abs(feedLevel(now.lambda) - feedLevel(last.lambda))).toBeLessThan(0.02)
      expect(Math.abs(now.jet - last.jet)).toBeLessThan(0.05)
      last = now
    }
    expect(last.lambda).toBeCloseTo(0.5, 3)
    expect(last.jet).toBe(1)
    expect(last.wind).toBe(1)
  })

  test('a disc whose sense flips fades out before it turns the other way', () => {
    const book = new RemnantBook()
    book.hole(1, { ...QUIET, lambda: 0.3 }, 0)
    let least = Infinity
    for (let t = TICK; t < 12; t += TICK) {
      least = Math.min(least, Math.abs(book.hole(1, { ...QUIET, lambda: -0.3 }, t).lambda))
    }
    expect(least).toBeLessThan(1e-3)
    expect(book.hole(1, { ...QUIET, lambda: -0.3 }, 12).lambda).toBeCloseTo(-0.3, 3)
  })

  test('it brightens twice as fast as it fades, whichever way its disc turns', () => {
    const moved = (from: number, to: number): number => {
      const book = new RemnantBook()
      book.hole(1, { ...QUIET, lambda: from }, 0)
      let last = from
      for (let k = 1; k <= 30; k++) {
        last = book.hole(1, { ...QUIET, lambda: to }, k * TICK).lambda
      }
      return Math.abs(feedLevel(last) - feedLevel(from))
    }
    for (const s of [1, -1]) {
      expect(moved(s * 0.01, s * 0.5)).toBeCloseTo(0.22, 3)
      expect(moved(s * 0.5, s * 0.01)).toBeCloseTo(0.11, 3)
      expect(moved(0, s * 0.5)).toBeCloseTo(0.22, 3)
      expect(moved(s * 0.5, -s * 0.5)).toBeCloseTo(0.11, 3)
    }
  })

  test('its level scale is even and turns back into the same ratio', () => {
    for (const l of [1, 0.3, 0.01, 1e-4, -0.02]) {
      expect(lambdaOfLevel(feedLevel(l))).toBeCloseTo(l, 9)
    }
    expect(feedLevel(1e-7)).toBe(0)
  })

  test('an axis that whirls at a fast clock turns slowly on screen and settles on the true one after', () => {
    const book = new RemnantBook()
    let last = book.hole(1, { ...QUIET, axis: 0 }, 0).axis
    let t = 0
    for (let k = 1; k < 300; k++) {
      t = k * TICK
      const now = book.hole(1, { ...QUIET, axis: k * 0.4 }, t).axis
      expect(Math.abs(now - last)).toBeLessThan(0.15 * TICK + 1e-9)
      last = now
    }
    for (let k = 0; k < 2400; k++) {
      t += TICK
      last = book.hole(1, { ...QUIET, axis: 2 }, t).axis
    }
    expect(Math.cos(last - 2)).toBeCloseTo(1, 6)
  })
})

describe('what a hole did is remembered', () => {
  test('a torn star fades in, lights the hole, stays at least 10 wall-s at any clock and fades out', () => {
    const book = new RemnantBook()
    book.clock(100)
    book.hole(1, QUIET, 0)
    book.note(torn(1, 100), 0.01)
    let t = 0
    let full = 0
    let after = 0
    for (; t < 20; t += TICK) {
      book.clock(100 + t * 64)
      const s = book.hole(1, QUIET, t)
      expect(s.tornAngle === 0 || s.tornAngle === 0.7).toBe(true)
      full += s.torn === 1 ? TICK : 0
      after = s.torn
    }
    expect(full).toBeGreaterThan(8)
    expect(after).toBe(0)
  })

  test('a star swallowed whole tears nothing, and a jet event shows a jet for some seconds', () => {
    const book = new RemnantBook()
    book.note(torn(1, 5, 0.7, false), 1)
    expect(book.tornAt(1, 2)).toBe(null)
    book.note(blew(2, 5), 1)
    expect(book.jetAt(2, 2)).toBe(true)
    expect(book.jetAt(2, 30)).toBe(false)
    expect(book.hole(2, QUIET, 2).jet).toBe(1)
  })

  test('the book stays bounded however many bodies and events pass through it', () => {
    const book = new RemnantBook()
    for (let id = 0; id < 20000; id++) {
      const t = id * 0.01
      book.hole(id, QUIET, t)
      book.neutron(id, PULSAR, t, 0)
      book.note(torn(id, t), t)
      book.note(blew(id, t), t)
    }
    expect(book.size).toBeLessThanOrEqual(2 * 4096 + 2 * 64)
  })
})

describe('a neutron star changes smoothly', () => {
  afterEach(() => setTwinkleStill(false))

  test('with motion turned down it stands still but still fades from one look to the next', () => {
    setTwinkleStill(true)
    const book = new RemnantBook()
    const from = book.neutron(1, PULSAR, 0, 0).phase
    for (let t = TICK; t < 6; t += TICK) {
      expect(book.neutron(1, { ...PULSAR, pulsar: false, beam: 0 }, t, 0).phase).toBe(from)
    }
    expect(book.neutron(1, PULSAR, 6, 0).hot).toBeLessThan(0.05)
  })

  test('a pulsar that goes quiet loses its light and heat in small steps and keeps turning', () => {
    const book = new RemnantBook()
    let last = { ...book.neutron(1, PULSAR, 0, 0) }
    for (let t = TICK; t < 6; t += TICK) {
      const now = { ...book.neutron(1, { ...PULSAR, pulsar: false, beam: 0 }, t, 0) }
      for (const k of NEUTRON_PARTS) {
        expect(Math.abs(now[k] - last[k])).toBeLessThan(0.05)
      }
      const turned = Math.atan2(Math.sin(now.phase - last.phase), Math.cos(now.phase - last.phase))
      expect(turned).toBeGreaterThan(0)
      expect(turned).toBeLessThan(0.05)
      last = now
    }
    expect(last.beam).toBe(0)
    expect(last.hot).toBe(0)
  })

  test('the same facts at the same times give the same entry, and one the map and the card both ask for moves once a frame', () => {
    const a = new RemnantBook()
    const b = new RemnantBook()
    for (let t = 0; t < 2; t += TICK) {
      a.neutron(1, PULSAR, t, 1)
      b.neutron(1, PULSAR, t, 1)
      b.neutron(1, PULSAR, t, 1)
    }
    expect(b.neutron(1, PULSAR, 2, 1)).toEqual(a.neutron(1, PULSAR, 2, 1))
  })
})
