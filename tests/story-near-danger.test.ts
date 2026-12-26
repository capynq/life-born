import { describe, expect, test } from 'bun:test'
import { packed } from '../src/story/base/math'
import { Screen } from '../src/story/base/screen'
import { paintFlame } from '../src/story/village/folk/fires'
import { fineFlame } from '../src/story/village/folk/near/fineFlame'
import { GROUND_CARD } from '../src/story/dash/card/card.constants'
import { GroundCard } from '../src/story/dash/card/groundCard'
import { COMES, SCAR } from '../src/story/danger/danger.constants'
import { leanOf } from '../src/story/danger/lean'
import { nearStone, NearScar } from '../src/story/danger/view/near/nearScar'
import { paintLump } from '../src/story/danger/view/paintRock'
import { paintWave } from '../src/story/glove/paintWaves'
import { GLOVE, GLOVE_PLACE, WAVE } from '../src/story/glove/glove.constants'
import type { Wave } from '../src/story/glove/wave'
import { seenAt } from '../src/story/hands/bench'
import { Camera } from '../src/story/land/craft/camera'
import { FORE, MIDDLE } from '../src/story/land/ground/ground.constants'
import { Here } from '../src/story/land/here'
import { Near } from '../src/story/land/near/near'
import { NEAR, NEAREST } from '../src/story/land/near/near.constants'
import { NearScreen } from '../src/story/land/near/nearScreen'
import { DT, madeGround } from './helpers/storyAfoot'
import { farming, landing, peopleWith, quietNews, withWorker } from './helpers/storyGround'

/* It knows of no world. */
const BLIND = { key: () => 'q' as const, where: () => null }

type Landing = ReturnType<typeof landing>
/* One step of the landing in these tests. */
const STEP = 1 / 30
const W = 720
const H = 450

const nearAt = (z: number): Near => {
  const near = new Near(z)
  near.fit(W, H)
  for (let t = 0; t < 4; t += DT) {
    near.step(DT, NEAREST.foot)
  }
  return near
}

/* By a village with the glove on, `z` near, and a rock on its way to a house `off` cells from him. */
function under(z: number, off: number, what: (l: Landing, near: Near) => void): void {
  withWorker((worker) => {
    const l = landing(worker)
    const { scene, says, go, input } = l
    go(40, () => scene.phase === 'foot')
    says.news = quietNews({ people: peopleWith([farming(scene.here.ground!.spot)]), peopled: true, lived: true })
    scene.afoot.send(null)
    go(20, () => scene.phase === 'aboard')
    go(4)
    go(60, () => scene.here.ground!.hamlets.length > 0 && scene.villages.folk.all.length > 0)
    const keys = Reflect.get(input, 'keys') as Set<string>
    keys.add('KeyS')
    go(8, () => scene.phase === 'foot')
    keys.clear()
    go(1)
    expect(scene.phase).toBe('foot')
    scene.works.hands.gear.wear(GLOVE, GLOVE_PLACE)
    scene.near.fit(W, H)
    Object.assign(scene.near, { to: Math.log(z), way: 0 })
    go(3)
    expect(scene.near.z).toBe(z)
    const { hearth } = scene.here.ground!.hamlets[0]
    const { pilot } = scene.afoot
    Object.assign(pilot, { col: hearth.col + 6, row: hearth.row + 14, goal: null })
    scene.danger.call()
    const { to } = scene.danger.rock!
    Object.assign(pilot, { col: to.col - off, row: to.row, goal: null })
    go(1.5)
    Object.assign(pilot, { col: to.col - off, row: to.row, goal: null })
    what(l, scene.near)
  })
}

/* Steps on, and gives how large the greatest step of the nearness was. */
function steps({ scene, go }: Landing, seconds: number, until = (): boolean => false): number {
  let most = 0
  for (let t = 0; t < seconds && !until(); t += STEP) {
    const was = scene.near.z
    go(STEP / 2)
    most = Math.max(most, Math.abs(Math.log(scene.near.z / was)))
  }
  return most
}

const shown = ({ scene: { here, near } }: Landing, x: number, y: number): boolean => {
  const [X, Y] = [near.across(here.x(x)), near.down(here.flat(y))]
  return X >= 0 && Y >= 0 && X <= W && Y <= H
}

describe('while a rock comes down', () => {
  for (const z of [5, 7]) {
    test(`from ${z} the view eases back until he and the place are seen, and is then as near as before`, () => {
      under(z, 75, (l, near) => {
        const { scene } = l
        const rock = scene.danger.rock!
        let most = steps(l, COMES.s, () => rock.left < 1.2)
        expect(near.z).toBeLessThan(z)
        expect(shown(l, scene.afoot.pilot.col, seenAt(scene.here, scene.afoot.pilot))).toBe(true)
        expect(shown(l, rock.spot.x, rock.spot.y)).toBe(true)
        most = Math.max(most, steps(l, 6, () => scene.danger.rock === null))
        most = Math.max(most, steps(l, 6))
        expect(near.z).toBe(z)
        expect(most).toBeLessThanOrEqual(NEAR.fastest * STEP + 1e-9)
      })
    })
  }

  test('a turn of the wheel meanwhile wins', () => {
    under(5, 75, (l, near) => {
      const { scene } = l
      steps(l, COMES.s, () => scene.danger.rock!.left < 2.6)
      const eased = near.z
      expect(eased).toBeLessThan(5)
      near.turn(-3)
      steps(l, 1.2)
      expect(scene.danger.rock).not.toBeNull()
      expect(near.z).toBeGreaterThan(eased)
      const own = near.z
      steps(l, 8)
      expect(near.z).toBeGreaterThanOrEqual(own)
    })
  })

  test('it gives way only as far as it must', () => {
    const rock = { spot: { x: 100, y: 0 }, first: { x: 100, y: -300 }, high: 300, flung: false, seen: { x: 100, y: -200 } } as never
    const fits = [40, 160, 320].map((x) => leanOf({ x: 100 - x, y: 0 }, rock, { half: { x: W / 2, y: H / 2 }, z: 1 }).fits)
    expect(fits[0]).toBeGreaterThanOrEqual(fits[1])
    expect(fits[1]).toBeGreaterThan(fits[2])
  })

  for (const z of [1, 3, 7]) {
    test(`a push strikes it where it is seen, from ${z}`, () => {
      under(z, 45, (l) => {
        const { scene, input, go } = l
        const rock = scene.danger.rock!
        go(COMES.s, () => rock.left < 1.25)
        /* The page gives where the pointer is in the picture; it is on the rock as drawn. */
        Object.assign(input, { mx: scene.here.x(rock.seen.x), my: scene.here.flat(rock.seen.y), clicked: true, held: true })
        go(1.6, () => rock.pushed > 0)
        Object.assign(input, { held: false })
        expect([rock.pushed, rock.flung]).toEqual([1, true])
      })
    })
  }
})

describe('a jolt', () => {
  const ground = madeGround(() => ({}))
  for (const z of [1, 2, 3, 5, 7]) {
    test(`moves the picture from ${z}, never past the edge of the ground nor of the sheet`, () => {
      const near = nearAt(z)
      const here = new Here()
      here.ground = ground
      for (const on of [MIDDLE, { col: 2, row: 2 }, { col: ground.w - 2, row: ground.h - 2 }]) {
        const camera = new Camera()
        camera.put(on)
        const seen: number[] = []
        for (let t = 0; t < 2; t += DT) {
          camera.follow(DT, on, on, near)
          camera.look(here, near, 1, t)
          const left = here.under(near.fx, near.fy)
          seen.push(near.fx - here.view.sx, near.fy - here.view.sy)
          expect(near.fx).toBeGreaterThanOrEqual(0)
          expect(near.fy).toBeGreaterThanOrEqual(0)
          expect(near.fx + W / near.z).toBeLessThanOrEqual(near.w + 1e-6)
          expect(near.fy + H / near.z).toBeLessThanOrEqual(near.h + 1e-6)
          expect(left.col).toBeGreaterThanOrEqual(-1)
          expect(here.view.cy - here.view.sy + near.fy).toBeGreaterThanOrEqual(-0.51)
          expect(here.view.cx - here.view.sx + near.fx + W / near.z).toBeLessThanOrEqual(ground.w + 0.51)
          expect(here.view.cy - here.view.sy + near.fy + H / near.z).toBeLessThanOrEqual(ground.h + 0.51)
        }
        if (on === MIDDLE) {
          expect((Math.max(...seen.filter((_, k) => k % 2 === 1)) - Math.min(...seen.filter((_, k) => k % 2 === 1))) * z).toBeGreaterThan(4)
        }
      }
    })
  }
})

const SIDE = 140
const GREY = packed(90, 90, 90)
const MID = SIDE / 2

function sheet(fine: number): Screen {
  if (fine === 1) {
    const p = new Screen()
    Object.assign(p, { w: SIDE, h: SIDE, px: new Uint8ClampedArray(SIDE * SIDE * 4) })
    p.px32 = new Uint32Array(p.px.buffer)
    p.px32.fill(GREY)
    return p
  }
  const p = new NearScreen()
  p.open(SIDE, SIDE, fine)
  p.close = fine
  p.px32.fill(GREY)
  return p
}

/* In cells: the box of all that differs from the bare sheet by at least `least` in some channel. */
function boxOf(fine: number, paint: (p: Screen) => void, least = 60): number[] {
  const p = sheet(fine)
  paint(p)
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (let o = 0; o < SIDE * SIDE * fine * fine; o++) {
    if (Math.max(...[0, 1, 2].map((q) => Math.abs(p.px[o * 4 + q] - 90))) >= least) {
      const [x, y] = [(o % (SIDE * fine)) / fine, Math.floor(o / (SIDE * fine)) / fine]
      box[0] = Math.min(box[0], x)
      box[1] = Math.min(box[1], y)
      box[2] = Math.max(box[2], x)
      box[3] = Math.max(box[3], y)
    }
  }
  return box
}

describe('from near it lies where it is from afar', () => {
  const FLAT = { x: (c: number) => c, flat: (r: number) => r } as Here
  const wave = (ux: number, uy: number): Wave => ({ x: MID, y: MID, ux, uy, gone: 60, far: 90, share: 1 }) as Wave
  const things: [string, (p: Screen) => void, number][] = [
    /* Its thin ends are a little brighter where whole cells are lit twice. */
    ['the wave to the right', (p) => paintWave(p, wave(1, 0), FLAT), 7],
    ['the wave up to the left', (p) => paintWave(p, wave(-0.6, -0.8), FLAT), 7],
    ['the rock', (p) => paintLump(p, { x: MID, y: MID, ux: 0.6, uy: -0.8, r: 8, long: 4 }, 1), 3],
    ['a flame', (p) => (p instanceof NearScreen ? fineFlame(p, { x: MID, y: MID, half: 5, high: 20 }, 1, 3) : paintFlame(MID, MID, 5, 20, 1, 3, (i, j, c) => p.ink(i, j, c))), 7],
  ]
  for (const [name, paint, slack] of things) {
    test(name, () => {
      const least = name.includes('wave') ? 110 : 60
      const far = boxOf(1, paint, least)
      for (const fine of [3, 7]) {
        boxOf(fine, paint, least).forEach((v, k) => expect(Math.abs(v - far[k])).toBeLessThanOrEqual(slack))
      }
    })
  }

  test('a wave is as wide as what it strikes', () => {
    const [, top, , low] = boxOf(7, (p) => paintWave(p, wave(1, 0), FLAT))
    expect(low - top).toBeGreaterThan(1.6 * (WAVE.half + WAVE.more))
    expect(low - top).toBeLessThanOrEqual(2 * (WAVE.half + WAVE.more) + 1)
  })

  test('the scar and its stone', () => {
    const box = boxOf(5, (p) => new NearScar(3).paint(p as NearScreen, MID, MID, 1), 24)
    expect(box[2] - box[0]).toBeGreaterThan(SCAR.r * 2)
    expect(box[2] - box[0]).toBeLessThan(SCAR.r * 4)
    expect(Math.abs((box[1] + box[3]) / 2 - MID)).toBeLessThan(SCAR.r * FORE * 0.35)
    const stone = boxOf(5, (p) => nearStone(p as NearScreen, MID, MID, 1, 1), 24)
    expect(stone[3] - stone[1]).toBeLessThan(11)
  })
})

describe('what helps her is ringed where it lies', () => {
  for (const z of [1, 3, 7]) {
    test(`from ${z}`, () => {
      withWorker((worker) => {
        const { scene, go, input } = landing(worker)
        go(40, () => scene.phase === 'foot')
        const { pilot } = scene.afoot
        const { bench } = scene.works
        pilot.goal = null
        bench.water = () => null
        scene.near.fit(W, H)
        Object.assign(scene.near, { to: Math.log(z), way: 0 })
        go(4)
        bench.yard.things.length = 0
        const thing = { kind: 'iron', col: pilot.col + 20, row: pilot.row, air: null }
        bench.yard.things.push(thing as never)
        const { lore } = scene.ports.finds
        lore.note('ground', 'iron')
        const card = new GroundCard(scene, input, lore, BLIND, true)
        Reflect.get(card, 'light').call(card, { of: 'hull', part: null })
        expect((Reflect.get(card, 'lit') as unknown[]).length).toBe(1)
        Object.defineProperty(card.card, 'open', { value: 1 })
        Object.assign(card.card, { paint: () => undefined })
        const at: number[][] = []
        const s = new Proxy({} as Screen, { get: (_, key) => (key === 'fine' ? 1 : (x: number, y: number) => void at.push([x, y])) })
        card.paint(s)
        const { near, here } = scene
        const mid = [near.across(here.x(thing.col)), near.down(here.flat(seenAt(here, thing)))]
        expect(at.length).toBeGreaterThan(0)
        const far = at.map(([x, y]) => Math.hypot(x - mid[0], y - mid[1]))
        expect(Math.max(...far)).toBeLessThan(GROUND_CARD.ring * z * 1.4 + 2)
        expect(Math.max(...far)).toBeGreaterThan(GROUND_CARD.ring * z * 0.8)
      })
    })
  }
})
