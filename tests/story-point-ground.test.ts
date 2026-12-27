import { describe, expect, test } from 'bun:test'
import { LINE } from '../src/story/land/line/line.constants'
import type { Answerer } from '../src/story/force/force'
import type { Ringed } from '../src/story/land/line/aim'
import type { Ground, Tree } from '../src/story/land/ground/ground'
import { seenAt } from '../src/story/hands/bench'
import { ROW as BELT } from '../src/story/gear/pieces.constants'
import { SEEK } from '../src/story/rod/rod.constants'
import { apart } from '../src/story/village/lay/lie'
import { landed } from './helpers/hintsRig'
import { leads, pointAt } from './helpers/pointRig'
import { madeGround } from './helpers/storyAfoot'
import { lineOn } from './helpers/storyGroundLine'
import { sparked } from './helpers/storyRod'

const ROW = 400
const COL = 600
const tree = (col: number, row = ROW): Tree => ({ col, row, high: 30, kind: 0 })
const flat = (trees: Tree[] = []): Ground => ({ ...madeGround(() => ({})), trees, isles: [] })
const UP = 14

function out(trees: Tree[]) {
  const r = lineOn(flat(trees), { col: COL, row: ROW })
  Object.assign(r.ship, { col: 300, row: 300 })
  r.pilot.look = 0
  r.run(0.3)
  return { ...r, on: (at: { col: number; row: number }, up = UP) => pointAt(r.input, r.here, at, up) }
}
const colOf = (k: Ringed | null): number | null => k && k.col

describe('the line takes what the pointer is on', () => {
  const [near, far, behind] = [tree(COL + 70), tree(COL + 150), tree(COL - 120)]

  test('the farther of two, and what is behind him; with the mouse still his own look leads', () => {
    const r = out([near, far, behind])
    expect(colOf(r.line.ringed)).toBe(near.col)
    r.on(far)
    r.step()
    expect(colOf(r.line.ringed)).toBe(far.col)
    r.on(behind)
    r.step()
    expect(colOf(r.line.ringed)).toBe(behind.col)
    leads(r.input, false)
    r.run(0.3)
    expect(colOf(r.line.ringed)).toBe(near.col)
  })

  test('and F throws there, though he walks the other way', () => {
    const r = out([near, far, behind])
    r.on(behind)
    r.run(0.4, { x: 1 })
    expect(r.pilot.col).toBeGreaterThan(COL + 10)
    expect(Math.cos(r.pilot.look)).toBeGreaterThan(0.9)
    expect(colOf(r.line.ringed)).toBe(behind.col)
    const from = r.pilot.col
    r.run(1.6, {}, true)
    expect(r.pilot.col).toBeLessThan(from - 40)
  })

  test('the closest by it, within a distance that forgives', () => {
    const r = out([near, far])
    r.on({ col: far.col + 18, row: ROW })
    r.step()
    expect(colOf(r.line.ringed)).toBe(far.col)
    r.on({ col: far.col + 60, row: ROW })
    r.step()
    expect(r.line.ringed).toBeNull()
  })

  test('nothing there: it flies toward the pointer and comes back empty', () => {
    const r = out([near])
    r.on({ col: COL, row: ROW + 90 }, 0)
    r.step()
    expect([r.line.ringed, r.line.aim.beyond]).toEqual([null, false])
    let low = 0
    r.run(1.2, {}, true, () => void (low = r.line.shot.out ? Math.max(low, r.line.shot.tip.y - r.line.hand.y) : low))
    expect(low).toBeGreaterThan(30)
    const to = r.line.aim.toward(r.line.hand)!
    expect(Math.abs(to.x - r.line.hand.x)).toBeLessThan(8)
    expect(to.y).toBeGreaterThan(r.line.hand.y + 30)
    expect(apart(r.pilot, { col: COL, row: ROW })).toBeLessThan(6)
  })

  test('too far off it is not ringed, and the end of his reach is told', () => {
    const lone = tree(COL + LINE.reach + 60)
    const r = out([near, lone])
    r.on(lone)
    r.step()
    expect([r.line.ringed, r.line.aim.beyond]).toEqual([null, true])
    const end = r.works.beyond!
    expect(end.x - r.line.hand.x).toBeGreaterThan(LINE.reach * 0.8)
    expect(end.x - r.line.hand.x).toBeLessThan(LINE.reach * 1.15)
    r.on(near)
    r.step()
    expect(r.works.beyond).toBeNull()
  })

  test('one that moves is kept as it goes by, and one out of a crowd is chosen', () => {
    const r = out([])
    const folk = Array.from({ length: 8 }, (_, k) => ({ col: COL + 80 + k * 14, row: ROW + (k % 2) * 6, hidden: false, swims: false, fallen: 0 }))
    r.line.living = { folk: () => folk as never, boats: () => [], beasts: () => [] }
    for (const who of folk) {
      r.on(who, 5)
      r.step()
      const { ringed } = r.line
      expect(ringed?.is === 'folk' && ringed.who === (who as never)).toBe(true)
    }
    const [who] = folk
    for (let k = 0; k < 60; k++) {
      who.row -= 1
      r.on(who, 5)
      r.step()
      const { ringed } = r.line
      expect(ringed?.is === 'folk' && [ringed.who === (who as never), ringed.row]).toEqual([true, who.row])
    }
  })

  test('on the rope the next one is chosen the same way', () => {
    const [first, ahead, back] = [tree(COL + 90), tree(COL + 230), tree(COL - 60)]
    const r = out([first, ahead, back])
    r.run(1.1, { y: 1 }, true)
    r.step({}, false)
    expect(r.line.ride.on).toBe(true)
    r.on(back)
    r.step()
    expect(colOf(r.line.ringed)).toBe(back.col)
    r.on(ahead)
    r.step()
    expect(colOf(r.line.ringed)).toBe(ahead.col)
  })
})

describe('the spark rod', () => {
  test('turns to what the pointer is on and strikes that, behind him and not the nearest', () => {
    const r = sparked()
    const { rod } = r.works.hands
    const some = r.beasts.herds.flatMap((k) => k.beasts).filter((k) => !k.young).slice(0, 2)
    const at = { col: r.pilot.col, row: r.pilot.row }
    const hold = (): void => some.forEach((k, n) => Object.assign(k, { col: at.col + (n === 0 ? 40 : -60), row: at.row, vx: 0, vy: 0 }))
    r.beasts.herds.forEach((h) => h.beasts.forEach((k, n) => Object.assign(k, { col: at.col + 400 + n * 10, row: at.row + 200 })))
    r.pilot.look = 0
    hold()
    r.run(0.9, true, hold)
    expect(rod.aimed!.at.col).toBeGreaterThan(at.col)
    rod.drop()
    r.works.hands.use.end?.()
    r.run(0.4, false, hold)
    rod.full = 1
    r.run(0.9, true, () => {
      hold()
      pointAt(r.input, r.here, some[1], 4)
    })
    expect(rod.aimed!.at.col).toBeLessThan(at.col)
    expect(rod.dir.x).toBeLessThan(-0.8)
  })

  test('a way key pressed after F turns it, though the pointer lies elsewhere; one still held from walking does not', () => {
    const r = sparked()
    const { bench, hands: { rod, use } } = r.works
    r.alone()
    const held = (...ways: [number, number][]): number => {
      rod.drop()
      rod.full = 1
      r.pilot.look = 0
      const point = { x: r.pilot.col + 80, y: seenAt(bench.here, r.pilot) - 10 }
      rod.raise(use, point)
      ways.forEach(([wx, wy]) => {
        for (let k = 0; k < 40; k++) {
          rod.step(1 / 60, { ...point, held: false, key: true, leads: true, wx, wy }, rod.gather!.held)
        }
      })
      return rod.dir.x
    }
    expect(held([-1, 0])).toBeGreaterThan(0.9)
    expect(held([-1, -1], [-1, 0])).toBeGreaterThan(0.9)
    expect(held([0, 0], [-1, 0])).toBeLessThan(-0.9)
    expect(held([-1, 0], [0, 0], [-1, 0], [0, 0])).toBeLessThan(-0.9)
  })

  test('on one too far off tells where its light ends', () => {
    const r = sparked()
    const { rod } = r.works.hands
    const [one] = r.beasts.herds[0].beasts.filter((k) => !k.young)
    r.beasts.herds.forEach((h) => h.beasts.forEach((k, n) => Object.assign(k, { col: r.pilot.col + 600 + n * 10, row: r.pilot.row + 200 })))
    Object.assign(one, { col: r.pilot.col - 190, row: r.pilot.row })
    pointAt(r.input, r.here, one, 6)
    const { x, y } = r.works.reach(r.input, 0, 0)
    const end = rod.short({ x, y })!
    expect(r.pilot.col - end.x).toBeGreaterThan(SEEK.reach * 0.7)
    expect(r.pilot.col - end.x).toBeLessThan(SEEK.reach * 1.1)
    Object.assign(one, { col: r.pilot.col - 50 })
    pointAt(r.input, r.here, one, 6)
    const by = r.works.reach(r.input, 0, 0)
    expect(rod.short({ x: by.x, y: by.y })).toBeNull()
  })
})

describe('the glass', () => {
  test('looks at what the pointer is on, on foot and from her, with Q', () => {
    const r = landed()
    const { glass, here } = r.scene
    r.draw()
    const [ahead, back] = [{ col: r.pilot.col + 50, row: r.pilot.row + 10 }, { col: r.pilot.col - 60, row: r.pilot.row + 14 }]
    r.bench.yard.things.splice(0, 9, ...[ahead, back].map((k, n) => ({ kind: 'iron', id: n, shape: 0, ...k, air: null })) as never[])
    r.pilot.look = 0
    const keys = Reflect.get(r.input, 'keys') as Set<string>
    keys.add('KeyQ')
    const spot = (): number | undefined => glass.scan.sight?.x
    leads(r.input, false)
    r.go(1.2)
    expect(spot()).toBeGreaterThan(r.pilot.col)
    pointAt(r.input, here, back, 3)
    r.go(1.2)
    expect(spot()).toBeCloseTo(back.col, -1)
    expect(Math.cos(r.pilot.look)).toBeLessThan(0)
    keys.clear()
  })
})

describe('the glove', () => {
  const inHand = () => {
    const r = landed()
    r.draw()
    r.hands.gear.wear('glove', 'belt1')
    r.hands.gear.choose(BELT.findIndex((place) => r.hands.gear.at(place) === 'glove'))
    return r
  }

  test('pushes what the pointer is on and he turns to it; too far off, the end of its reach is told', () => {
    const r = inHand()
    const hits: string[] = []
    const mark = (name: string, dx: number) => ({ name, at: { col: r.pilot.col + dx, row: r.pilot.row + 4 } })
    const all = [mark('ahead', 36), mark('back', -36), mark('far', -170)]
    const marks: Answerer = { aim: (force, x, y) => {
      const k = force === 'push' ? all.find(({ at }) => Math.hypot(at.col - x, seenAt(r.scene.here, at) - y) < 9) : undefined
      return k === undefined ? null : { at: k.at, off: 0, stand: k.at, near: (who) => apart(who, k.at) < 60, hit: () => void hits.push(k.name), over: () => false }
    } }
    r.hands.answerers.add(marks)
    r.pilot.look = 0
    const keys = Reflect.get(r.input, 'keys') as Set<string>
    const fresh = Reflect.get(r.input, 'fresh') as Set<string>
    const at = (name: string) => all.find((k) => k.name === name)!.at
    pointAt(r.input, r.scene.here, at('far'), 0)
    r.go(0.3)
    const end = r.scene.works.beyond!
    expect(r.pilot.col - end.x).toBeGreaterThan(40)
    expect(r.pilot.col - end.x).toBeLessThan(80)
    pointAt(r.input, r.scene.here, at('back'), 0)
    r.go(0.3)
    expect(r.scene.works.beyond).toBeNull()
    expect(Math.cos(r.pilot.look)).toBeGreaterThan(0.9)
    keys.add('KeyF')
    fresh.add('KeyF')
    r.go(0.4)
    expect(Math.cos(r.pilot.look)).toBeLessThan(-0.9)
    r.go(1)
    keys.clear()
    r.go(0.3)
    expect(hits[0]).toBe('back')
  })
})
