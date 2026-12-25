import { describe, expect, test } from 'bun:test'
import { FORE, MIDDLE, WET } from '../src/story/land/ground/ground.constants'
import { EDGE, STEP_UP } from '../src/story/land/pilot/pilot.constants'
import { airLegs } from '../src/story/leap/airPose'
import { pullOf } from '../src/story/leap/gravity'
import { Mainland } from '../src/story/leap/mainland'
import type { Ground } from '../src/story/land/ground/ground'
import { Here, type Cell } from '../src/story/land/here'
import { LEAP } from '../src/story/leap/leap.constants'
import { afootOn, DT, madeGround } from './helpers/storyAfoot'
import { groundOf } from './helpers/storyCleft'

const FLAT = madeGround(() => ({}))
const AT = { col: MIDDLE.col + 80, row: MIDDLE.row + 60 }
const EAST = { x: 1, y: 0 }

describe('a leap', () => {
  test('only with the springs, and Space does not take him home', () => {
    const none = afootOn(FLAT, AT, false)
    expect(none.leap().s).toBe(0)
    const s = afootOn(FLAT, { col: MIDDLE.col + 4, row: MIDDLE.row + 40 })
    expect(s.leap().high).toBeGreaterThan(5)
    expect(s.run(4)).toBe(false)
    expect(Math.hypot(s.pilot.col - MIDDLE.col - 4, s.pilot.row - MIDDLE.row - 40)).toBeLessThan(2)
  })

  test('a run goes on in it, and a held key carries him farther than a tap', () => {
    const still = afootOn(FLAT, AT).leap(EAST)
    const ran = afootOn(FLAT, AT)
    ran.run(1, EAST)
    const pace = ran.pilot.vx
    const tap = ran.leap(EAST)
    expect(tap.far / tap.s).toBeGreaterThan(pace * 1.1)
    expect(tap.far).toBeGreaterThan(still.far)
    const held = afootOn(FLAT, AT)
    held.run(1, EAST)
    expect(held.leap({ ...EAST, rest: true }).far).toBeGreaterThan(tap.far * 1.4)
  })

  test('one after another they grow, up to an end, and a walk brings him back to his pace', () => {
    const s = afootOn(FLAT, { col: 120, row: AT.row })
    s.run(0.6, EAST)
    const far: number[] = []
    for (let k = 0; k < 7; k++) {
      s.run(0.05, EAST)
      far.push(s.leap(EAST).far)
    }
    expect(far[2]).toBeGreaterThan(far[0] * 1.15)
    expect(Math.max(...far) / far[6]).toBeLessThan(1.1)
    s.run(1.5, EAST)
    expect(s.pilot.vx).toBeLessThan(LEAP.stand * 1.3)
  })

  test('he goes up, tucks his knees and reaches for the ground, one pose after the other', () => {
    for (const way of [EAST, { x: 0, y: 1 }]) {
      const s = afootOn(FLAT, AT)
      s.run(0.4, way)
      s.step({ ...way, act: true })
      const poses: string[] = []
      for (; s.pilot.aloft; s.step(way)) {
        const pose = airLegs(s.pilot).join('|')
        if (pose !== poses[poses.length - 1]) {
          poses.push(pose)
        }
      }
      expect(new Set(poses).size).toBe(3)
      expect(poses).toHaveLength(3)
      expect(poses[1].length).toBeLessThan(poses[0].length)
    }
  })

  test('a key pressed just before he comes down counts, and one held makes him bound', () => {
    const s = afootOn(FLAT, AT)
    s.step({ act: true })
    while (s.pilot.climb < 8) {
      s.step()
    }
    while (s.pilot.climb > 4) {
      s.step()
    }
    s.step({ act: true })
    s.run(0.25)
    expect(s.pilot.aloft).toBe(true)
    const b = afootOn(FLAT, AT)
    b.step({ act: true, rest: true })
    let ups = 0
    let was = true
    for (let k = 0; k < 4 / DT; k++) {
      b.step({ rest: true })
      ups += b.pilot.aloft && !was ? 1 : 0
      was = b.pilot.aloft
    }
    expect(ups).toBeGreaterThan(1)
  })

  test('is long and slow on a light moon, and never endless', () => {
    const earth = { massEarth: 1, radiusEarth: 1 }
    const moon = { massEarth: 0.012, radiusEarth: 0.27 }
    const on = (planet: typeof earth): ReturnType<ReturnType<typeof afootOn>['leap']> => {
      const s = afootOn(FLAT, AT)
      s.afoot.springs.leap.pull = pullOf({ planet })
      s.run(0.6, EAST)
      return s.leap(EAST)
    }
    expect(on(moon).s).toBeGreaterThan(on(earth).s * 1.8)
    expect(on(moon).far).toBeGreaterThan(on(earth).far * 1.8)
    expect(on({ massEarth: 1e-6, radiusEarth: 0.05 }).s).toBeLessThan(2.5)
  })
})

describe('no leap', () => {
  test('with something in his arms, nor beside a thing he could take', () => {
    const laden = afootOn(FLAT, AT)
    laden.works.hands.held.item = { kind: 'iron', shape: 1, id: -1 }
    laden.step({ act: true })
    expect([laden.pilot.aloft, laden.pilot.bend]).toEqual([false, 1])
    expect(laden.leap(EAST).s).toBe(0)
    laden.run(0.3)
    expect(laden.pilot.bend).toBe(0)
    laden.works.hands.held.item = null
    expect(laden.leap(EAST).s).toBeGreaterThan(0.3)
    const beside = afootOn(FLAT, AT)
    beside.works.bench.yard.things.push({ kind: 'iron', shape: 1, id: 3, col: AT.col + 5, row: AT.row, air: null } as never)
    expect(beside.leap().s).toBe(0)
    beside.run(0.3)
    beside.pilot.put({ col: AT.col - 60, row: AT.row }, null)
    expect(beside.leap().s).toBeGreaterThan(0.3)
  })
})

describe('ledges and islets', () => {
  const LEDGE = STEP_UP + 9
  const steps = madeGround((col) => ({ top: col > AT.col + 30 ? LEDGE : 0 }))

  test('a ledge that stops a walk is reached by a leap, and a cliff is not', () => {
    const walks = afootOn(steps, AT)
    walks.run(3, EAST)
    expect(walks.here.height(walks.pilot.col, walks.pilot.row)).toBe(0)
    walks.pilot.put(AT, null)
    walks.run(0.2, EAST)
    walks.leap(EAST)
    expect(walks.here.height(walks.pilot.col, walks.pilot.row)).toBe(LEDGE)
    const cliff = afootOn(madeGround((col) => ({ top: col > AT.col + 30 ? 90 : 0 })), AT)
    cliff.run(0.2, EAST)
    cliff.leap({ ...EAST, rest: true })
    expect(cliff.pilot.col).toBeLessThanOrEqual(AT.col + 31)
  })

  /* Land to the west with his ship, a strait, and an islet: a round one of `r` cells. */
  const sea = (gap: number, r: number): ReturnType<typeof madeGround> => madeGround((col, row) => ({ wet: col < AT.col + 20 || Math.hypot(col - AT.col - 20 - gap - r, row - AT.row) < r ? WET.land : WET.deep }))

  test('over a strait he comes to an islet, and too far out the sea brings him to land from where he walks to her', () => {
    const near = afootOn(sea(40, 16), AT)
    near.run(0.3, EAST)
    near.leap({ ...EAST, rest: true })
    expect(near.here.wet(near.pilot.col, near.pilot.row)).toBe(WET.land)
    expect(near.pilot.col).toBeGreaterThan(AT.col + 58)
    const far = afootOn(sea(300, 16), AT)
    far.run(0.3, EAST)
    far.leap(EAST)
    far.run(3)
    expect(far.here.wet(far.pilot.col, far.pilot.row)).toBeLessThan(WET.deep)
    expect(far.pilot.col).toBeLessThan(AT.col + 21)
  })

  test('from an islet, whichever way he leaps, he comes home', () => {
    const land = sea(70, 9)
    const isle = { col: AT.col + 20 + 70 + 9, row: AT.row }
    for (let k = 0; k < 8; k++) {
      const s = afootOn(land, isle)
      const way = { x: Math.cos((k * Math.PI) / 4), y: Math.sin((k * Math.PI) / 4) }
      s.leap(way)
      s.run(3)
      expect({ k, wet: s.here.wet(s.pilot.col, s.pilot.row) }).toEqual({ k, wet: WET.land })
      expect(s.pilot.col).toBeLessThan(AT.col + 21)
      s.pilot.goal = { col: s.ship.col, row: s.ship.row + 40 }
      s.run(14)
      expect(Math.hypot(s.pilot.col - s.ship.col, s.pilot.row - s.ship.row - 40)).toBeLessThan(4)
    }
  })

  test('he never leaves the made ground', () => {
    const s = afootOn(FLAT, { col: 60, row: AT.row })
    for (let k = 0; k < 6; k++) {
      s.leap({ x: -1, y: 0, rest: true })
    }
    expect(s.pilot.col).toBeGreaterThan(0)
    expect(s.here.at(s.pilot.col, s.pilot.row)).toBeGreaterThan(-1)
  })
})

describe('the way back out of the sea', () => {
  const g = groundOf('temperate', 12, 21 * 128 + 90)
  const here = Object.assign(new Here(), { ground: g })
  const DOOR = { col: MIDDLE.col, row: MIDDLE.row + 40 }
  const blocked = (col: number, row: number): boolean => (col * 13 + row * 7) % 11 === 0

  /* All the land he can walk to from her door, looked through cell by cell. */
  function reached(): Cell[] {
    const w = g.w >> 1
    const seen = new Set<number>([(DOOR.row / 2) * w + DOOR.col / 2])
    for (const from of seen) {
      const [c, r] = [from % w, Math.floor(from / w)]
      for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const [x, y] = [(c + i) * 2, (r + j) * 2]
        const inside = x >= EDGE.x && y >= EDGE.top && x <= g.w - EDGE.x && y <= g.h - EDGE.foot
        if (inside && here.wet(x, y) < WET.deep && Math.abs(here.height(x, y) - here.height(c * 2, r * 2)) <= STEP_UP) {
          seen.add((r + j) * w + c + i)
        }
      }
    }
    return [...seen].sort((a, b) => a - b).map((k) => ({ col: (k % w) * 2, row: Math.floor(k / w) * 2 }))
  }

  test('is the nearest free place of all he can walk to from her', () => {
    const all = reached().filter((k) => !blocked(k.col, k.row))
    expect(all.length).toBeGreaterThan(20000)
    const mainland = new Mainland()
    const far = (a: Cell, b: Cell): number => (a.col - b.col) ** 2 + ((a.row - b.row) / FORE) ** 2
    for (let k = 0; k < 300; k++) {
      const off = k % 2 === 0 ? 0 : 0.35
      const to = { col: 21 + off + ((k * 331) % 1300), row: 30 + off + ((k * 197) % 660) }
      expect(mainland.nearest(here, DOOR, to, blocked)).toEqual(all.reduce((a, b) => (far(b, to) < far(a, to) ? b : a)))
    }
  })

  test('is found while he still walks, and never looked for on a dry world', () => {
    const work = (ground: Ground): { n: number; from: number } => {
      const s = afootOn(ground, AT)
      s.run(1)
      return (s.afoot.springs as unknown as { mainland: { n: number; from: number } }).mainland
    }
    const { n, from } = work(g)
    expect(n).toBeGreaterThan(20000)
    expect(from).toBe(n)
    expect(work(FLAT)).toMatchObject({ n: 1, from: 0 })
  })
})

test('the picture runs ahead of him in a leap, but not for calm eyes', () => {
  const lead = (calm: boolean): number => {
    const s = afootOn(FLAT, AT, true, calm)
    s.run(0.5, EAST)
    s.step({ ...EAST, act: true })
    s.step(EAST)
    expect(s.pilot.aloft).toBe(true)
    return s.afoot.springs.eye.col - s.pilot.col
  }
  expect(lead(false)).toBeGreaterThan(30)
  expect(lead(true)).toBe(0)
})

describe('by mouse', () => {
  test('a press on him that is let go farther off sends him there, a press beside him does not', () => {
    const go = (from: number, water = false): ReturnType<typeof afootOn> => {
      const s = afootOn(FLAT, AT)
      if (water) {
        Object.assign(s.works.bench, { water: () => ({ alive: false }) })
      }
      const { input, pilot, here } = s
      input.mx = here.x(pilot.col) + from
      input.my = here.y(pilot.row, pilot.col) - 8
      input.held = true
      s.step({ click: { x: input.mx, y: input.my } })
      input.mx = here.x(pilot.col) + 50
      input.my = here.y(pilot.row, pilot.col)
      s.run(0.15)
      input.held = false
      s.step()
      return s
    }
    const s = go(0)
    expect(s.pilot.aloft).toBe(true)
    s.run(1.5)
    expect(Math.abs(s.pilot.col - AT.col - 50)).toBeLessThan(5)
    expect(go(30).pilot.aloft).toBe(false)
    expect(go(0, true).pilot.aloft).toBe(false)
  })
})
