import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Draws } from '../src/render/closer/draws'
import { colOf, rowOf, realCell, shiftOf, spotAt } from '../src/story/land/edge/spots'
import { STEP } from '../src/story/land/edge/edge.constants'
import { nearestShore } from '../src/story/land/footing'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import type { Ground } from '../src/story/land/ground/ground'
import { FRAME } from '../src/story/land/ground/ground.constants'
import { LIMB, SHIP } from '../src/story/land/land.constants'
import type { LandScene } from '../src/story/land/landScene'
import { hangOf, placeOf } from '../src/story/land/spot'
import { footSpots } from '../src/story/land/view/ship/lander'
import { samplePlanet } from '../src/surface'
import { FALL, farming, greenPrep, peopleWith, quietNews, withWorker } from './helpers/storyGround'
import { aboard } from './helpers/storyLow'
import { changes, seenOf, type Seen } from './helpers/storySeen'

const WAYS = { KeyW: { on: [0, -1], back: 'KeyS' }, KeyA: { on: [-1, 0], back: 'KeyD' }, KeyS: { on: [0, 1], back: 'KeyW' }, KeyD: { on: [1, 0], back: 'KeyA' } } as const
const STEP_S = 1 / 30

/* Where she and the middle of the picture are in the world, whatever ground is under her. */
function inWorld({ ship, near, here, camera }: LandScene) {
  const { at } = here.ground!
  const eye = camera.middle(here.ground!, near)
  return { col: ship.col + at.col, row: ship.row + at.row, eyeCol: eye.col + at.col, eyeRow: eye.row + at.row, z: ship.z.x }
}

/* She flies until `spots` other grounds were under her; nothing on the way may be anything but low flight, and nothing may leap. */
function flown(scene: LandScene, go: (s: number, until?: () => boolean) => void, spots: number, until: () => boolean = () => false): number[] {
  const over: number[] = []
  let was = inWorld(scene)
  let spot = scene.here.ground!.spot
  let slow = 0
  go(40, () => {
    expect(scene.phase).toBe('low')
    const now = inWorld(scene)
    const most = 170 * STEP_S
    expect(Math.max(Math.abs(now.col - was.col), Math.abs(now.row - was.row), Math.abs(now.eyeCol - was.eyeCol), Math.abs(now.eyeRow - was.eyeRow))).toBeLessThan(most)
    expect(Math.abs(now.z - was.z)).toBeLessThan(5)
    if (scene.here.ground!.spot !== spot) {
      spot = scene.here.ground!.spot
      over.push(spot)
      slow = Math.hypot(scene.ship.vx, scene.ship.vy)
      expect(slow).toBeGreaterThan(60)
    }
    was = now
    return over.length >= spots || until()
  })
  return over
}

/* The share of the cells both grounds show, away from their ends, that differ. */
function differs(a: Ground, b: Ground, of: 'floor' | 'wet' | 'tones'): number {
  const by = shiftOf(a.spot, b.spot)
  let all = 0
  let other = 0
  for (let row = Math.max(0, by.row) + 20; row < Math.min(FRAME.h, FRAME.h + by.row) - 40; row++) {
    for (let col = Math.max(0, by.col) + 20; col < Math.min(FRAME.w, FRAME.w + by.col) - 20; col++) {
      all++
      other += a[of][row * FRAME.w + col] === b[of][(row - by.row) * FRAME.w + col - by.col] ? 0 : 1
    }
  }
  return other / all
}

describe('over the edge of the ground', () => {
  test('she comes to the next piece of the same world, low and flying, and the way back is to the land she left', () => {
    withWorker((worker) => {
      for (const [code, { on: [x, y], back }] of Object.entries(WAYS)) {
        const { scene, go, press, free } = aboard(worker)
        const { ground } = scene.here
        const first = inWorld(scene)
        press(code)
        go(0.5)
        const [next] = flown(scene, go, 1)
        const by = shiftOf(ground!.spot, next)
        expect([Math.sign(by.col), Math.sign(by.row)]).toEqual([x, y])
        go(2)
        free()
        press(back)
        expect(flown(scene, go, 1)).toEqual([ground!.spot])
        const now = inWorld(scene)
        expect(Math.abs(x === 0 ? now.col - first.col : now.row - first.row)).toBeLessThan(20)
        expect(scene.here.ground!.floor).toBe(ground!.floor)
      }
    })
  }, 120_000)

  test('two pieces are one land where both are seen', () => {
    const bake = (spot: number, prep: RigPrep = greenPrep): Ground => bakeGround({ prep, cell: spot, find: false, people: null, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0, isle: null, sun: { side: -0.6, up: 0.5 } })
    for (const [col, row, cols, rows] of [[60, 30, 11, 0], [60, 30, 0, 7], [20, 40, 11, 0], [100, 20, 0, 7]]) {
      const [a, b] = [bake(spotAt(col, row)), bake(spotAt(col + cols, row + rows))]
      expect(differs(a, b, 'floor')).toBeLessThan(0.001)
      expect(differs(a, b, 'wet')).toBeLessThan(0.001)
      expect(differs(a, b, 'tones')).toBeLessThan(0.03)
    }
  }, 60_000)

  test('where the round of the world closes the land goes on too, with its grass, trees and stones', () => {
    const bake = (cell: number): Ground => bakeGround({ prep: greenPrep, cell, find: false, people: null, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0, isle: null, sun: { side: -0.6, up: 0.5 } })
    for (const [col, row, cols, rows] of [[125, 30, 11, 0], [60, 125, 0, 7], [100, 124, 0, 7]]) {
      const [a, b] = [bake(spotAt(col, row)), bake(spotAt(col + cols, row + rows))]
      expect(differs(a, b, 'tones')).toBeLessThan(0.12)
      const by = shiftOf(a.spot, b.spot)
      const grown = (g: Ground, on: { col: number; row: number }): Seen[] => ([['tree', g.trees], ['stone', g.stones]] as const).flatMap(([what, all]) => all.map((k) => ({ what, col: k.col + on.col, row: k.row + on.row }))).filter((k) => k.col > by.col + 20 && k.col < FRAME.w - 20 && k.row > by.row + 20 && k.row < FRAME.h - 20)
      const all = grown(a, { col: 0, row: 0 })
      expect(all.length).toBeGreaterThan(50)
      expect(changes(all, grown(b, by)).length).toBeLessThan(all.length * 0.08)
    }
  }, 60_000)

  test('where he did what lasts the land is the same from any other spot, however near', () => {
    const bake = (cell: number, worked: number[]): Ground => bakeGround({ prep: greenPrep, cell, find: false, people: null, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0, isle: null, worked, sun: { side: -0.6, up: 0.5 } })
    const spots = [spotAt(94, 44), spotAt(23, 21), spotAt(60, 34), spotAt(100, 50), spotAt(46, 32)]
    let raised = 0
    for (const spot of spots) {
      const there = spotAt(colOf(spot), rowOf(spot) - 3)
      const own = bake(spot, [spot, there])
      raised += differs(own, bake(there, []), 'floor')
      expect(differs(own, bake(there, [spot, there]), 'floor')).toBeLessThan(0.02)
    }
    expect(raised).toBeGreaterThan(0.05)
  }, 60_000)

  test('what was done there is there again, and its village is the same one', () => {
    withWorker((worker) => {
      const { scene, go, press, free, says } = aboard(worker)
      const { spot } = scene.here.ground!
      says.news = quietNews({ people: peopleWith([farming(spot + 6)]), lived: true, peopled: true })
      go(12)
      const { ground } = scene.here
      const { yard } = scene.works.bench
      expect(ground!.hamlets.length).toBe(1)
      const { hearth, huts } = ground!.hamlets[0]
      const gone = yard.things.splice(yard.things.findIndex((k) => k.id >= 0), 1)[0].id
      scene.works.bench.finds.take(yard.key!, gone)
      const lie = yard.things.map((k) => k.id)
      expect(lie).not.toContain(gone)
      const places = huts.map(({ col, row }) => [Math.round(col), Math.round(row)])

      press('KeyD')
      go(0.5)
      const [next] = flown(scene, go, 1)
      const by = shiftOf(spot, next)
      const seen = scene.here.ground!.hamlets.find((k) => k.id === ground!.hamlets[0].id)!
      expect([Math.round(seen.hearth.col + by.col), Math.round(seen.hearth.row + by.row)]).toEqual([Math.round(hearth.col), Math.round(hearth.row)])
      expect(seen.huts.map(({ col, row }) => [Math.round(col + by.col), Math.round(row + by.row)])).toEqual(places)
      expect(scene.works.bench.yard).not.toBe(yard)
      free()
      press('KeyA')
      expect(flown(scene, go, 1)).toEqual([spot])
      expect(scene.here.ground!.hamlets[0].huts.map(({ col, row }) => [Math.round(col), Math.round(row)])).toEqual(places)
      const again = scene.works.bench.yard.things.map((k) => k.id)
      expect(again).toEqual(expect.arrayContaining(lie))
      expect(again).not.toContain(gone)
    })
  }, 60_000)

  test('villages at the rim, houses, boats, iron and scraps, stay as they are at every crossing, on all eight ways to and fro', () => {
    const others = { KeyW: 'KeyS', KeyA: 'KeyD', KeyS: 'KeyW', KeyD: 'KeyA' } as const
    const ways = [['KeyD'], ['KeyA'], ['KeyW'], ['KeyS'], ['KeyD', 'KeyW'], ['KeyD', 'KeyS'], ['KeyA', 'KeyW'], ['KeyA', 'KeyS']] as const
    withWorker((worker) => {
      const met = new Set<string>()
      for (const way of ways) {
        const { scene, go, press, free, says } = aboard(worker)
        const { spot } = scene.here.ground!
        const about = [-18, -11, -5, 0, 6, 12, 19].flatMap((col) => [-12, -6, 1, 7, 13].map((row) => spotAt(colOf(spot) + col, rowOf(spot) + row)))
        says.news = quietNews({ people: peopleWith(about.map((cell, k) => farming(cell, { id: k + 3, size: 0.1 }))), lived: true, peopled: true })
        go(12)
        let [was, inner] = [seenOf(scene), seenOf(scene, 14)]
        let on = scene.here.ground!.spot
        let crossed = 0
        const moved: string[] = []
        const fly = (codes: readonly string[]): void => {
          free()
          codes.forEach(press)
          crossed = 0
          go(40, () => {
            const [now, near] = [seenOf(scene), seenOf(scene, 14)]
            if (scene.here.ground!.spot !== on) {
              on = scene.here.ground!.spot
              crossed++
              inner.forEach((k) => met.add(k.what.split(' ')[0]))
              moved.push(...changes(inner, now).filter((k) => k.startsWith('-')), ...changes(was, near).filter((k) => k.startsWith('+')))
            }
            was = now
            inner = near
            return crossed >= 3
          })
          expect([way, codes, crossed >= 3, moved]).toEqual([way, codes, true, []])
        }
        fly(way)
        fly(way.map((k) => others[k]))
      }
      expect([...met]).toEqual(expect.arrayContaining(['house', 'field', 'boat', 'iron', 'tree']))
    })
  }, 180_000)

  test('going up from the far side of the world she comes out over the rim nearest to it, not over the place she came down at', () => {
    withWorker((worker) => {
      const { scene, go, press } = aboard(worker)
      const hang = hangOf(FALL.prep, FALL.light, FALL.time, FALL.turn)
      const place = () => placeOf(hang, realCell(scene.here.ground!.spot))
      press('KeyD')
      go(0.5)
      flown(scene, go, 12, () => !place().front && Math.hypot(place().x, place().y) > 0.1)
      const { x, y, front } = place()
      expect(front).toBe(false)
      scene.way.lift(scene.here, scene.ship)
      const { u, v } = scene.way.over
      expect(Math.hypot(u, v)).toBeCloseTo(LIMB, 6)
      expect(Math.atan2(v, u)).toBeCloseTo(Math.atan2(y, x), 6)
    })
  }, 60_000)

  test('a window of any size lets her over every edge', () => {
    withWorker((worker) => {
      for (const [w, h] of [[960, 480], [1280, 360], [1280, 720], [1920, 1080], [3400, 1400]]) {
        for (const [code, { back }] of Object.entries(WAYS)) {
          const { scene, go, press, free } = aboard(worker)
          scene.fit({ w, h })
          const { spot } = scene.here.ground!
          press(code)
          go(0.5)
          expect([w, h, code, flown(scene, go, 1).length]).toEqual([w, h, code, 1])
          free()
          press(back)
          go(0.5)
          expect([w, h, code, flown(scene, go, 1)[0]]).toEqual([w, h, code, spot])
        }
      }
    })
  }, 120_000)

  test('while the next piece is not ready she waits at the edge, and then flies on; space is never the way out', () => {
    withWorker((worker) => {
      const { scene, desk, press } = aboard(worker)
      const { spot } = scene.here.ground!
      press('KeyD')
      for (let t = 0; t < 20; t += STEP_S) {
        scene.step(STEP_S)
        expect(scene.phase === 'low' || t < 0.2).toBe(true)
      }
      expect(scene.here.ground!.spot).toBe(spot)
      desk.answer()
      for (let t = 0; t < 1; t += STEP_S) {
        scene.step(STEP_S)
      }
      expect(scene.phase).toBe('low')
      expect(scene.here.ground!.spot).not.toBe(spot)
    })
  }, 60_000)

  test('a piece takes a second to make where many live, and still nothing holds her, however she turns', () => {
    withWorker((worker) => {
      const { scene, desk, press, free } = aboard(worker)
      const codes = Object.keys(WAYS)
      const draws = new Draws(11)
      let [turns, left, crossed, on] = [0, 0, 0, scene.here.ground!.spot]
      for (let t = 0; t < 120; t += STEP_S) {
        if (t >= turns) {
          free()
          const k = Math.floor(draws.next() * 4)
          press(codes[k])
          if (draws.next() < 0.4) {
            press(codes[(k + 1) % 4])
          }
          turns = t + 0.4 + draws.next() * 5
        }
        left = desk.asked.length === 0 ? 1 : left - STEP_S
        if (left <= 0) {
          desk.answer(1)
          left = 1
        }
        scene.step(STEP_S)
        crossed += scene.here.ground!.spot === on ? 0 : 1
        on = scene.here.ground!.spot
        /* Held she would have the end of the ground at the end of the picture. */
        const { near, camera, here: { ground } } = scene
        const { col, row } = camera.middle(ground!, near)
        expect(Math.min(col - near.half.x, ground!.w - near.half.x - col, row - near.half.y, ground!.h - near.half.y - row)).toBeGreaterThan(0.01)
      }
      expect(crossed).toBeGreaterThan(6)
    })
  }, 120_000)

  test('a piece that cannot be made is asked for three times, and then she goes over to one a little nearer', () => {
    withWorker((worker) => {
      const { scene, go, desk, press, free } = aboard(worker)
      const { spot } = scene.here.ground!
      desk.asked.length = 0
      press('KeyD')
      let asked = 0
      for (let t = 0; t < 20 && scene.lands.pieces.lost.size === 0; t += STEP_S) {
        scene.step(STEP_S)
        asked += desk.asked.filter((k) => k.kind === 'beside').length
        desk.fail()
      }
      expect(asked).toBe(3)
      expect([scene.phase, scene.here.ground!.spot]).toEqual(['low', spot])
      const lost = [...scene.lands.pieces.lost.keys()]
      expect(lost).toContain(spotAt(colOf(spot) + STEP.cols, rowOf(spot)))
      go(20, () => scene.here.ground!.spot !== spot)
      expect(scene.here.ground!.spot).not.toBe(spot)
      expect(lost).not.toContain(scene.here.ground!.spot)
      free()
      press('KeyA')
      expect(flown(scene, go, 1)).toEqual([spot])
    })
  }, 60_000)

  test('the open sea goes on: there is no shore to come down on, and still she flies back', () => {
    const prep: RigPrep = { ...greenPrep, planet: samplePlanet('ocean', 4242), cls: 'ocean' }
    withWorker((worker) => {
      const { scene, go, press, free } = aboard(worker, quietNews({ prep }), { ...FALL, prep })
      const { spot } = scene.here.ground!
      const isSea = () => nearestShore(scene.here, scene.ship, footSpots(scene.ship.heading, SHIP.len), scene.works.full) === null
      press('KeyA')
      go(0.5)
      const over = flown(scene, go, 9, isSea)
      expect(isSea()).toBe(true)
      free()
      press('Space')
      go(4)
      expect(scene.phase).toBe('low')
      expect(scene.ship.goal).toBeNull()
      free()
      press('KeyD')
      expect(flown(scene, go, over.length).at(-1)).toBe(spot)
      free()
      press('Space')
      go(40, () => scene.phase === 'foot')
      expect(scene.phase as string).toBe('foot')
    })
  }, 60_000)
})
