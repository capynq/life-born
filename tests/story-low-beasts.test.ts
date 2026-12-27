import { describe, expect, test } from 'bun:test'
import { shiftOf } from '../src/story/land/edge/spots'
import type { LandScene } from '../src/story/land/landScene'
import { isPasture } from '../src/story/beasts/herd/footing'
import type { Herd } from '../src/story/beasts/herd/herd'
import { apart } from '../src/story/village/lay/lie'
import { BEASTLY } from '../src/story/hands/things/strewn'
import { amongBeasts, MEADOW } from './helpers/storyBeasts'
import { withWorker } from './helpers/storyGround'
import { aboard } from './helpers/storyLow'
import { changes, seenOf } from './helpers/storySeen'

const WAYS = [['KeyD', 'KeyA'], ['KeyA', 'KeyD'], ['KeyW', 'KeyS'], ['KeyS', 'KeyW']] as const

const inWorld = ({ here }: LandScene, { col, row }: { col: number; row: number }) => ({ col: col + here.ground!.at.col, row: row + here.ground!.at.row })
const names = (herds: readonly Herd[]): string[] => herds.map((k) => `${k.spot}/${k.which}`).sort()

/* Whether that place of the world is in the picture. */
function isSeen({ here, near, camera }: LandScene, { col, row }: { col: number; row: number }): boolean {
  const { at } = here.ground!
  const eye = camera.middle(here.ground!, near)
  const half = near.halfAt(near.whole)
  return Math.abs(col - at.col - eye.col) < half.x && Math.abs(row - at.row - eye.row) < half.y
}

/* She flies until `spots` other grounds were under her; `each` is asked in every frame, with whether she has just crossed. */
function flies({ scene, go, press, free }: ReturnType<typeof aboard>, code: string, spots: number, each: (crossed: boolean) => void = () => undefined): void {
  free()
  press(code)
  let on = scene.here.ground!.spot
  let n = 0
  go(60, () => {
    const now = scene.here.ground!.spot
    n += now === on ? 0 : 1
    each(now !== on)
    on = now
    return n >= spots
  })
  expect(n).toBe(spots)
}

describe('herds as she flies over the end of a ground', () => {
  test('keep their place on the world and what they are at, whichever way she goes', () => {
    withWorker((worker) => {
      let met = 0
      const goals = { same: 0, others: 0 }
      for (const [code, back] of WAYS) {
        const made = aboard(worker)
        const { scene } = made
        const minds = () => new Map(scene.beasts.herds.flatMap((h) => h.all.map((k) => [k, { ...inWorld(scene, k), does: k.does, goal: k.goal === null ? null : inWorld(scene, k.goal), home: inWorld(scene, h.root ?? h.home) }] as const)))
        let was = minds()
        let seen = seenOf(scene, 14)
        let wide = seenOf(scene, -14)
        const watch = (crossed: boolean): void => {
          const now = minds()
          for (const [who, at] of now) {
            expect(was.has(who) || !isSeen(scene, at)).toBe(true)
          }
          if (crossed) {
            met += seen.filter((k) => k.what.startsWith('beast')).length
            expect(changes(seen, seenOf(scene)).filter((k) => k.startsWith('- beast'))).toEqual([])
            expect(changes(wide, seenOf(scene)).filter((k) => k.startsWith('+ beast'))).toEqual([])
            for (const [who, { home, does, goal }] of now) {
              const before = was.get(who)
              if (before === undefined) {
                continue
              }
              const isSame = does === before.does && (goal === null || before.goal === null ? goal === before.goal : Math.hypot(goal.col - before.goal.col, goal.row - before.goal.row) < 0.01)
              goals[isSame ? 'same' : 'others']++
              expect(Math.hypot(now.get(who)!.col - before.col, now.get(who)!.row - before.row)).toBeLessThan(4)
              expect(Math.hypot(home.col - before.home.col, home.row - before.home.row)).toBeLessThan(0.01)
            }
          }
          was = now
          seen = seenOf(scene, 14)
          wide = seenOf(scene, -14)
        }
        flies(made, code, 3, watch)
        flies(made, back, 3, watch)
      }
      expect(met).toBeGreaterThan(0)
      expect(goals.others).toBeLessThan(goals.same * 0.05)
    })
  }, 180_000)

  test('left behind they are there again when she is back, and none comes out of nothing where she was', () => {
    withWorker((worker) => {
      const made = aboard(worker)
      const { scene } = made
      const [herd] = scene.beasts.herds
      expect(herd).toBeDefined()
      const first = scene.here.ground!.spot
      const [who] = herd.beasts
      who.fed = 3
      const many = herd.beasts.length
      const home = inWorld(scene, herd.home)
      const seen = new Map<number, string[]>()
      let back = 0
      const tells = (crossed: boolean): void => {
        const { spot } = scene.here.ground!
        if (crossed && seen.has(spot)) {
          expect(names(scene.beasts.herds)).toEqual(expect.arrayContaining(seen.get(spot)!))
          back++
        } else if (!seen.has(spot) || back === 0) {
          seen.set(spot, names(scene.beasts.herds).filter((k) => k.startsWith(`${spot}/`)))
        }
      }
      flies(made, 'KeyD', 4, tells)
      expect(scene.beasts.herds).not.toContain(herd)
      flies(made, 'KeyA', 4, tells)
      expect(scene.here.ground!.spot).toBe(first)
      expect(back).toBeGreaterThan(2)
      expect([...seen.values()].flat().length).toBeGreaterThan(2)
      expect(scene.beasts.herds).toContain(herd)
      expect([herd.beasts.length, who.fed]).toEqual([many, 3])
      const now = inWorld(scene, herd.root ?? herd.home)
      expect([Math.round(now.col), Math.round(now.row)]).toEqual([Math.round(home.col), Math.round(home.row)])
      const all = scene.beasts.herds.map((k) => `${k.spot}/${k.which}`)
      expect(new Set(all).size).toBe(all.length)
      expect(isPasture(scene.beasts.land, herd.home)).toBe(true)
    })
  }, 120_000)

  test('the dead, the fruit he took and the one he laid down are on the whole world, each once', () => {
    withWorker((worker) => {
      const made = aboard(worker)
      const { scene } = made
      const { bench } = scene.works
      const [herd] = scene.beasts.herds
      const gourds = () => bench.yard.things.filter((k) => k.kind === 'gourd')
      const places = (list: ReturnType<typeof gourds>) => list.map((k) => ({ id: k.id, col: Math.round(inWorld(scene, k).col), row: Math.round(inWorld(scene, k).row) }))
      const own = gourds()
      expect(own.length).toBeGreaterThan(2)
      const [taken, moved] = own
      bench.finds.take(bench.yard.key!, taken.id)
      bench.yard.things.splice(bench.yard.things.indexOf(taken), 1)
      bench.finds.take(bench.yard.key!, moved.id)
      bench.yard.things.splice(bench.yard.things.indexOf(moved), 1)
      const [who] = herd.beasts
      herd.loses(who)
      const at = inWorld(scene, who)
      const lie = places(own.slice(2))
      const spot = scene.here.ground!.spot
      const once = (): void => {
        const ids = bench.yard.things.map((k) => k.id).filter((k) => k >= 0)
        expect(new Set(ids).size).toBe(ids.length)
        expect(ids).not.toContain(taken.id)
      }
      flies(made, 'KeyD', 1, once)
      const by = shiftOf(spot, scene.here.ground!.spot)
      expect(by.col).toBeGreaterThan(0)
      const { ship } = scene
      const laid = { ...moved, col: Math.round(ship.col), row: Math.round(ship.row), laid: true as const }
      const [there] = places([laid])
      bench.yard.things.push(laid)
      flies(made, 'KeyD', 2, once)
      flies(made, 'KeyA', 3, once)
      const now = places(gourds())
      expect(now).toEqual(expect.arrayContaining([...lie, there]))
      expect(herd.lost).toContain(who)
      expect(apart(inWorld(scene, who), at)).toBeLessThan(0.01)
      expect((bench.finds.strewn.state ?? []).every((k) => k.id < BEASTLY)).toBe(true)
    })
  }, 120_000)
})

test('a tame beast past the end of the ground is nothing to get up on', () => {
  const r = amongBeasts()
  const { who, run, stand, hand } = r
  Object.defineProperty(who, 'tame', { get: () => true })
  const at = (col: number): boolean => {
    Object.assign(who, { col, row: MEADOW.rows / 2 })
    stand({ col: Math.max(8, col - 6), row: MEADOW.rows / 2 })
    run(1 / 60)
    hand()
    return r.dealings.riding.who === who
  }
  expect(at(-5)).toBe(false)
  expect(at(20)).toBe(true)
})
