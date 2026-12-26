import { describe, expect, test } from 'bun:test'
import { Seam } from '../src/story/hands/weld/seam'
import { ARM } from '../src/story/hands/hands.constants'
import type { Load } from '../src/story/hands/things/load'
import { DRAW } from '../src/story/leap/leap.constants'
import { pullOn } from '../src/story/leap/pull'
import { MIDDLE, WET } from '../src/story/land/ground/ground.constants'
import type { Ground } from '../src/story/land/ground/ground'
import { Voyage } from '../src/story/land/craft/voyage'
import type { Cell } from '../src/story/land/here'
import type { Will } from '../src/story/land/will'
import { LADDER } from '../src/story/land/land.constants'
import type { Afar } from '../src/story/village/afar'
import type { Village } from '../src/story/village/village'
import { CAUGHT } from '../src/story/yonder/yonder.constants'
import { afootOn, DT, madeGround } from './helpers/storyAfoot'
import { farOf, groundOf } from './helpers/storyCleft'

type Out = ReturnType<typeof afootOn>

const FLAT = madeGround(() => ({}))
const AT = { col: MIDDLE.col + 80, row: MIDDLE.row + 60 }
const EAST = { x: 1, y: 0 }

function bearing(g: Ground, at: Cell, kind: Load = 'gleam'): Out {
  const s = afootOn(g, { col: at.col, row: at.row })
  s.works.hands.held.raise({ kind, shape: 0, id: 990 }, at.col, at.row - ARM.over)
  s.run(0.8)
  return s
}

/* How far what he bears is from its place over his head, as both are seen, at the worst until he stands again. */
function astray(s: Out, will: Parameters<Out['step']>[0] = {}): number {
  const { works, pilot, here } = s
  let worst = 0
  for (let t = 0; t < 6 && (pilot.aloft || s.afoot.springs.away); t += DT) {
    s.step(will)
    const { at } = works.hands.held
    const head = pilot.row - here.height(pilot.col, pilot.row) - pilot.climb - ARM.over
    worst = Math.max(worst, Math.hypot(at.x - pilot.col, at.y - head))
  }
  return worst
}

describe('what he bears', () => {
  test('goes with him through the air, up and down, from a run too', () => {
    const s = bearing(FLAT, AT)
    s.run(0.5, EAST)
    const from = s.pilot.col
    s.step({ ...EAST, act: true, rest: true })
    expect(s.pilot.aloft).toBe(true)
    expect(astray(s, { ...EAST, rest: true })).toBeLessThan(12)
    expect(s.pilot.col - from).toBeGreaterThan(40)
    expect([s.works.hands.held.item?.kind, s.pilot.arms, s.pilot.laden]).toEqual(['gleam', true, true])
  })

  test('is let go by the glove when he leaps while it is held out, and is not thrown when he is down', () => {
    const s = bearing(FLAT, AT)
    const { held } = s.works.hands
    Object.assign(s.input, { mx: s.here.x(AT.col) + 30, my: s.here.y(AT.row, AT.col), held: true })
    held.grip = true
    s.run(0.3)
    expect(held.at.x - s.pilot.col).toBeGreaterThan(12)
    s.step({ act: true })
    s.run(0.35)
    expect([s.pilot.aloft, held.grip]).toEqual([true, false])
    expect(Math.abs(held.at.x - s.pilot.col)).toBeLessThan(3)
    s.input.held = false
    s.run(2)
    expect(held.item?.kind).toBe('gleam')
  })

  test('goes with him through the sea', () => {
    const s = bearing(madeGround((col) => ({ wet: col < AT.col + 20 ? WET.land : WET.deep })), AT)
    s.step({ ...EAST, act: true })
    while (s.pilot.aloft) {
      s.step(EAST)
    }
    expect(s.afoot.springs.wash.on).toBe(true)
    expect(astray(s)).toBeLessThan(6)
    expect(s.pilot.col).toBeLessThan(AT.col + 21)
  })

  test('goes with him down the cleft and up again', () => {
    const g = groundOf('barren', 77, 30 * 128 + 60, { south: false, pull: 133 })
    const s = bearing(g, g.yonder?.prints.at(-1) as Cell)
    for (let k = 0; k < 8 && !s.afoot.springs.fling.on; k++) {
      s.step({ x: 0, y: -1, act: true })
      for (let t = 0; t < 3 && s.pilot.aloft && !s.afoot.springs.fling.on; t += DT) {
        s.step({ x: 0, y: -1 })
      }
    }
    expect(s.afoot.springs.fling.on).toBe(true)
    expect(s.here.height(s.pilot.col, s.pilot.row) + s.pilot.climb).toBeLessThan(CAUGHT / 2)
    expect(astray(s)).toBeLessThan(10)
    expect(s.here.lost(s.pilot.col, s.pilot.row)).toBe(false)
  })
})

/* Up from a stand, and on until he is within `up` cells of the ground again, or at the top for Infinity. */
function falling(s: Out, up: number): void {
  s.step({ act: true })
  while (s.pilot.lift > 0 || s.pilot.climb > up) {
    s.step()
  }
  expect(s.pilot.aloft).toBe(true)
}

/* A press on his ship, where she is seen; the button is up again at the next step. */
function pressShip(s: Out): void {
  s.over.ship = true
  Object.assign(s.input, { mx: s.here.x(s.ship.col), my: s.here.y(s.ship.row, s.ship.col), held: true })
  s.step({ click: { x: s.input.mx, y: s.input.my } })
  Object.assign(s.input, { held: false, mx: -999, my: -999 })
  s.over.ship = false
}

describe('in the air', () => {
  test('the key of the hands waits for the ground if that is near, and is forgotten if it is not', () => {
    const laid = (up: number): boolean => {
      const s = bearing(FLAT, AT)
      let fresh = true
      falling(s, up)
      s.input.took = (key) => key === 'KeyE' && fresh && !(fresh = false)
      s.step()
      expect(s.works.hands.held.item).not.toBeNull()
      s.run(1.5)
      return s.works.hands.held.item === null
    }
    expect([laid(5), laid(Infinity)]).toEqual([true, false])
  })

  test('a press on his ship neither turns him nor sends him leaping: he walks home when he is down', () => {
    const s = afootOn(FLAT, { col: MIDDLE.col + 120, row: MIDDLE.row + 70 })
    s.run(0.4, EAST)
    s.step({ ...EAST, act: true })
    s.run(0.1)
    const { left, vx } = s.pilot
    pressShip(s)
    expect([s.pilot.left, s.pilot.vx]).toEqual([left, vx])
    let leaps = 0
    let was = s.pilot.aloft
    let home = false
    for (let t = 0; t < 12 && !home; t += DT) {
      home = s.step()
      leaps += Number(s.pilot.aloft && !was)
      was = s.pilot.aloft
    }
    expect([home, leaps]).toEqual([true, 0])
  })

  test('sent home by the smoke he comes down first, leaps no more and goes aboard', () => {
    for (const rest of [false, true]) {
      const s = afootOn(FLAT, { col: MIDDLE.col + 60, row: MIDDLE.row + 40 })
      s.step({ ...EAST, act: true, rest })
      s.run(0.1, { rest })
      s.input.held = true
      s.afoot.send(null)
      s.step({ rest })
      s.input.held = false
      expect(s.pilot.aloft).toBe(true)
      expect(s.run(20)).toBe(true)
    }
  })

  test('clicked in the air, the smoke of others beyond takes him to them, whatever key he still holds; one pressed on the ground does not', () => {
    const others = { id: 5, cell: 9 } as Village
    const smoke = { hit: (x: number) => x === 1, whose: { hamlet: null, village: others, at: AT, many: 1 } } as unknown as Afar
    const s = afootOn(FLAT, { col: MIDDLE.col + 60, row: MIDDLE.row + 40 })
    const way = new Voyage(smoke, s.ship, s.afoot, () => null)
    const step = (will: Partial<Will>): boolean => {
      const sought = way.seeks({ x: 0, y: 0, keys: false, click: null, held: false, rise: false, act: false, rest: false, ...will })
      return s.step(sought ? { ...will, click: null } : will)
    }
    s.step({ ...EAST, act: true })
    s.run(0.1, EAST)
    step({ ...EAST, keys: true, click: { x: 1, y: 0 } })
    for (let t = 0; t < 0.2; t += DT) {
      step({ ...EAST, keys: true })
    }
    expect(s.afoot.springs.away).toBe(true)
    expect(way.bound).toBe(others)
    let home = false
    for (let t = 0; t < 20 && !home; t += DT) {
      home = step({})
    }
    expect(home).toBe(true)
    expect(way.bound).toBe(others)
    s.pilot.put({ col: MIDDLE.col + 60, row: MIDDLE.row + 40 }, null)
    step({ ...EAST, keys: true })
    expect(way.bound).toBeNull()
  })

  test('a press on the ground after it calls that way home off', () => {
    const s = afootOn(FLAT, { col: MIDDLE.col + 60, row: MIDDLE.row + 40 })
    s.step({ ...EAST, act: true })
    s.run(0.1)
    s.afoot.send(null)
    s.step({ click: { x: s.here.x(AT.col), y: s.here.y(AT.row, AT.col) } })
    expect(s.run(12)).toBe(false)
  })

  test('with something in his arms that press takes it home to her', () => {
    const s = bearing(FLAT, AT)
    s.step({ act: true })
    s.run(0.1)
    pressShip(s)
    expect(s.run(8)).toBe(true)
    expect(s.works.hands.held.item?.kind).toBe('gleam')
    s.works.hands.stow()
    s.works.hands.rest(1)
    s.works.hands.rest(1)
    expect(s.works.bench.needs.grown.pieces).toEqual(['gleam'])
  })

  test('a leap is no way home: who was on it stays out until he is sent again', () => {
    const s = afootOn(FLAT, { col: MIDDLE.col + 120, row: MIDDLE.row + 70 })
    pressShip(s)
    s.run(0.3)
    expect(s.pilot.goal).not.toBeNull()
    s.step({ act: true })
    expect(s.pilot.goal).toBeNull()
    s.run(1.5)
    s.pilot.put({ col: s.ship.col, row: s.ship.row + LADDER.row }, null)
    expect(s.run(1)).toBe(false)
  })

  test('there is none while his torch burns', () => {
    const s = afootOn(FLAT, { col: MIDDLE.col + 30, row: MIDDLE.row + 20 })
    const { hands } = s.works
    const seam = new Seam('legs', { kind: 'iron', shape: 0, id: 1 })
    hands.torch.light(seam, null)
    s.input.down = (key) => (key === 'KeyF' ? 1 : 0)
    s.step({ act: true })
    expect([hands.busy, s.pilot.aloft]).toEqual([true, false])
    s.input.down = () => 0
    s.run(0.3)
    s.step({ act: true })
    expect([hands.busy, s.pilot.aloft]).toEqual([false, true])
  })
})

describe('where he is sent', () => {
  const g = groundOf('barren', 77, 30 * 128 + 60, { south: false, pull: 133 })

  test('by a press over the cleft is firm ground, and he comes there', () => {
    const [last] = (g.yonder?.isles ?? []).slice(-1)
    const s = afootOn(g, MIDDLE)
    for (const [i, j] of [[34, 0], [-34, 0], [0, 26]]) {
      const to = { col: last.col + i, row: last.row + j }
      expect(s.here.lost(to.col, to.row)).toBe(true)
      s.pilot.put(MIDDLE, null)
      Object.assign(s.input, { mx: s.here.x(to.col), my: s.here.y(to.row, to.col) })
      s.step({ click: { x: s.input.mx, y: s.input.my } })
      const { goal } = s.pilot
      expect(goal).not.toBeNull()
      expect(s.here.lost((goal as Cell).col, (goal as Cell).row)).toBe(false)
    }
  })

  test('no goal of before is left after the sea or the cleft gave him back', () => {
    const shore = madeGround((col) => ({ wet: col < AT.col + 20 ? WET.land : WET.deep }))
    const s = afootOn(shore, AT)
    s.pilot.goal = { col: AT.col - 150, row: AT.row }
    s.step({ ...EAST, act: true })
    s.run(4, {})
    const { col, row } = s.pilot
    s.run(1)
    expect(farOf({ col, row }, s.pilot)).toBeLessThan(1)
    expect(s.pilot.goal).toBeNull()
  })
})

describe('by mouse', () => {
  /* Taken hold of so far over his boots, pulled there and let go. */
  const pulled = (up: number, x: number, y: number): Out => {
    const s = afootOn(FLAT, AT)
    const from = { x: s.here.x(AT.col), y: s.here.y(AT.row, AT.col) - up }
    Object.assign(s.input, { mx: from.x, my: from.y, held: true })
    s.step({ click: from })
    s.run(0.05)
    Object.assign(s.input, { mx: from.x + x, my: from.y + y })
    s.run(0.05)
    s.input.held = false
    s.step()
    return s
  }

  test('a mere press on him, wherever on his body, is no leap; a pull is one, toward where it goes', () => {
    for (const up of [0, 6, 12, 14, 16, 19]) {
      expect(pulled(up, 0, 0).pilot.aloft).toBe(false)
      const s = pulled(up, 60, 0)
      expect(s.pilot.aloft).toBe(true)
      expect(s.pilot.vx).toBeGreaterThan(20)
    }
    expect(pulled(6, -60, 0).pilot.vx).toBeLessThan(-20)
  })

  test('a pull is read the same for all who leap: from where he was taken hold of, a unit long and as hard as it is long', () => {
    expect(pullOn({ x: 5, y: 5 }, { x: 5 + DRAW.least - 1, y: 5 }).power).toBe(0)
    expect(pullOn({ x: 5, y: 5 }, { x: 5, y: 5 - DRAW.full / 2 })).toEqual({ x: 0, y: -1, power: 0.5 })
    expect(pullOn({ x: 5, y: 5 }, { x: 5 - 3 * DRAW.full, y: 5 })).toEqual({ x: -1, y: 0, power: 1 })
  })
})

test('a tap leaves the ground at once, and a key held on makes the same leap higher and longer', () => {
  const up = (holds: number): { first: number; high: number; far: number } => {
    const s = afootOn(FLAT, AT)
    s.run(0.5, EAST)
    const from = s.pilot.col
    s.step({ ...EAST, act: true, rest: true })
    s.step({ ...EAST, rest: true })
    const first = s.pilot.climb
    let high = first
    for (let t = 2 * DT; s.pilot.aloft; t += DT) {
      s.step({ ...EAST, rest: t < holds })
      high = Math.max(high, s.pilot.climb)
    }
    return { first, high, far: s.pilot.col - from }
  }
  const [tap, half, long] = [up(0), up(0.1), up(0.4)]
  expect([tap.first > 0, tap.first === long.first]).toEqual([true, true])
  expect(half.high).toBeGreaterThan(tap.high * 1.4)
  expect(long.high).toBeGreaterThan(half.high * 1.2)
  expect(long.far).toBeGreaterThan(tap.far * 1.4)
})
