import { describe, expect, test } from 'bun:test'
import { Gear } from '../src/story/gear/gear'
import type { Cell } from '../src/story/land/here'
import { isOwn } from '../src/story/land/edge/core'
import { CORE } from '../src/story/land/edge/edge.constants'
import { MIDDLE } from '../src/story/land/ground/ground.constants'
import type { LandScene } from '../src/story/land/landScene'
import type { Storm } from '../src/story/rod/storm/storm'
import { lampsOf, type Lamp } from '../src/story/rod/storm/site'
import { CLOUD, POSTS, SITE } from '../src/story/rod/storm/storm.constants'
import { apart } from '../src/story/village/lay/lie'
import { withWorker } from './helpers/storyGround'
import { aboard, flies, inWorld, WAYS } from './helpers/storyLow'
import { changes, seenOf } from './helpers/storySeen'

const OURS = /^[-+] (lamp|scar|rod)/
const ours = (all: string[]): string[] => all.filter((k) => OURS.test(k))

/* He has the line and no rod yet: where she came down one stands in a storm. */
function stormy(worker: Parameters<typeof aboard>[0]) {
  const gear = new Gear()
  gear.wear('line', 'belt2')
  const made = aboard(worker, undefined, undefined, gear)
  expect(made.scene.currents.storms.length).toBe(1)
  return { ...made, gear }
}

const rodsOf = ({ works }: LandScene) => works.bench.yard.things.filter((k) => k.kind === 'rod')
/* So little moves in a frame. */
const STILL = 0.01

describe('the rod, its storm and what it woke, as she flies over the end of a ground', () => {
  test('keep their place on the world, whichever way she goes, and none comes or goes within the picture', () => {
    withWorker((worker) => {
      const met = { storms: 0, lamps: 0, scars: 0, gathering: 0 }
      for (const [code, back] of WAYS) {
        const made = stormy(worker)
        const { scene, scene: { currents } } = made
        const known = new Set<Storm>(currents.storms)
        const places = (): Map<Lamp | Storm, Cell> => new Map<Lamp | Storm, Cell>([...currents.lamps.map((k) => [k, inWorld(scene, k)] as const), ...currents.storms.map((k) => [k, inWorld(scene, k.home)] as const)])
        const char = (): void => {
          const { trees } = scene.here.ground!
          const { col, row } = scene.camera.middle(scene.here.ground!, scene.near)
          currents.burns.scars = trees.filter((k) => Math.hypot(k.col - col, k.row - row) < 120).slice(0, 8).map((at) => ({ at, s: 60 }))
        }
        char()
        let was = places()
        let seen = seenOf(scene, 14)
        let wide = seenOf(scene, -14)
        const watch = (crossed: boolean): void => {
          const now = places()
          if (crossed) {
            expect(ours(changes(seen, seenOf(scene)))).toEqual([])
            expect(ours(changes(wide, seenOf(scene))).filter((k) => k.startsWith('+'))).toEqual([])
            met.scars += currents.burns.scars.length
            for (const [who, at] of now) {
              if (was.has(who)) {
                expect(apart(at, was.get(who)!)).toBeLessThan(STILL)
                met[currents.lamps.includes(who as Lamp) ? 'lamps' : 'storms']++
              }
            }
            met.gathering += currents.storms.filter((k) => !known.has(k)).length
            expect(currents.storms.every((k) => known.has(k) || k.whole < STILL)).toBe(true)
            expect(new Set(currents.storms.map((k) => k.seed)).size).toBe(currents.storms.length)
            currents.storms.forEach((k) => known.add(k))
            expect(currents.lamps.filter((k) => k.of === scene.here.ground!.spot && !isOwn(k, SITE.over, SITE.under))).toEqual([])
            char()
          }
          was = now
          seen = seenOf(scene, 14)
          wide = seenOf(scene, -14)
        }
        flies(made, code, 3, watch)
        flies(made, back, 3, watch)
      }
      expect(Object.values(met).every((k) => k > 0)).toBe(true)
    })
  }, 180_000)

  test('no lamp stands where it would be seen from the ground beside, or under the ship, wherever the rod is', () => {
    const rims = [{ col: CORE.left, row: CORE.top + SITE.over }, { col: CORE.right, row: CORE.top + SITE.over }, { col: CORE.left, row: CORE.bottom - SITE.under }, { col: CORE.right, row: CORE.bottom - SITE.under }]
    let asked = 0
    const all = rims.flatMap((at) => Array.from({ length: 400 }, (_, n) => lampsOf(at, n, () => ++asked % 3 === 0)).flat())
    expect(all.length).toBeGreaterThan(1000)
    expect(all.filter((k) => !isOwn(k, SITE.over, SITE.under) || apart(k, MIDDLE) <= POSTS.ship)).toEqual([])
  })

  test('left behind they are there again when she is back: the rod, a lamp he woke, and no second storm', () => {
    withWorker((worker) => {
      const made = stormy(worker)
      const { scene, scene: { currents } } = made
      const first = scene.here.ground!.spot
      const [storm] = currents.storms
      const [lamp] = currents.lamps
      const [rod] = rodsOf(scene)
      const places = [storm.home, lamp, rod].map((k) => inWorld(scene, k))
      let t = 0
      const ticks = currents.t
      lamp.lit = 1e4
      flies(made, 'KeyD', 3)
      expect(currents.storms).not.toContain(storm)
      expect(currents.lamps).not.toContain(lamp)
      flies(made, 'KeyA', 3)
      t = currents.t - ticks
      expect(scene.here.ground!.spot).toBe(first)
      expect(currents.storms.filter((k) => k.seed === first)).toEqual([storm])
      expect(currents.lamps).toContain(lamp)
      expect(rodsOf(scene).length).toBe(1)
      const now = [storm.home, lamp, rodsOf(scene)[0]].map((k) => inWorld(scene, k))
      now.forEach((k, n) => expect(apart(k, places[n])).toBeLessThan(STILL))
      expect(Math.abs(1e4 - lamp.lit - t)).toBeLessThan(0.1)
    })
  }, 120_000)

  test('he who took one meanwhile finds none where he left it', () => {
    withWorker((worker) => {
      const made = stormy(worker)
      flies(made, 'KeyD', 2)
      made.gear.wear('rod', 'belt3')
      flies(made, 'KeyA', 2)
      expect(rodsOf(made.scene)).toEqual([])
      expect(made.scene.currents.storms.length).toBeGreaterThan(0)
    })
  }, 120_000)

  test('a crack still in the air stays where it struck, and the shade lies under its cloud on every ground', () => {
    withWorker((worker) => {
      const made = stormy(worker)
      const { scene, scene: { currents } } = made
      const { arcs } = scene.works.hands.rod
      const deepest = (): number => {
        const { col, row } = inWorld(scene, currents.storms[0].at)
        const out = new Uint8Array(9)
        currents.shade!.row(Math.round(row), Math.round(col) - 4, Math.round(col) + 5, out)
        return Math.min(...out)
      }
      const full = deepest()
      expect(full).toBeGreaterThan(0)
      let was = { x: 0, y: 0 }
      let met = 0
      flies(made, 'KeyD', 1, (crossed) => {
        const { at } = scene.here.ground!
        if (crossed) {
          met += arcs.lights.length
          expect(arcs.lights[0].x + at.col).toBeCloseTo(was.x, 3)
          expect(arcs.lights[0].y + at.row).toBeCloseTo(was.y, 3)
        } else {
          arcs.lights = [{ x: 900, y: 300, r: 9, t: 0, much: 0.01 }]
          was = { x: 900 + at.col, y: 300 + at.row }
        }
      })
      expect(met).toBe(1)
      expect(scene.here.ground!.at.col).not.toBe(0)
      expect(deepest()).toBe(full)
      currents.storms[0].whole = 0.5
      expect(Math.abs(deepest() - full / 2)).toBeLessThanOrEqual(1)
    })
  }, 60_000)

  test('a storm over a ground she comes to draws together slowly, and strikes no sooner', () => {
    withWorker((worker) => {
      const made = stormy(worker)
      const { currents } = made.scene
      const [storm] = currents.storms
      Object.assign(storm, { whole: 0, due: 1, coming: null, n: 0 })
      made.go(CLOUD.gathers * 0.5)
      expect([storm.n, storm.coming, storm.whole > 0.4 && storm.whole < 0.6]).toEqual([0, null, true])
      made.go(CLOUD.gathers * 0.5 + 3)
      expect([storm.n > 0, storm.whole]).toEqual([true, 1])
    })
  }, 60_000)
})
