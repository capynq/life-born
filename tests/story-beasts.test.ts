import { describe, expect, test } from 'bun:test'
import { Beasts } from '../src/story/beasts/beasts'
import type { Company } from '../src/story/beasts/company'
import { kindsOf } from '../src/story/beasts/herd/place'
import { HABITS } from '../src/story/beasts/herd/herd.constants'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { WET } from '../src/story/land/ground/ground.constants'
import type { Ground } from '../src/story/land/ground/ground'
import { Here } from '../src/story/land/here'
import { Puffs } from '../src/story/land/craft/puffs'
import { Tracks } from '../src/story/land/view/tracks'
import { inHomes } from '../src/story/village/homes'
import { apart, offBy } from '../src/story/village/lay/lie'
import { samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { DT } from './helpers/storyAfoot'
import { farming, greenPrep, landing, peopleWith, withWorker } from './helpers/storyGround'
import { leave, take } from '../src/story/land/settle'

const CELL = 4775
const LIGHT = { x: 0.9, y: 0.4 }
const bake = (seed: number, lives = true): Ground => bakeGround({ prep: { ...greenPrep, planet: samplePlanet(lives ? 'temperate' : 'barren', seed), cls: lives ? 'temperate' : 'barren', starSeed: seed, look: lives ? greenPrep.look : { ...NEUTRAL_LOOK } }, cell: CELL, find: true, people: null, light: LIGHT, time: 100, turn: 0 })
const VILLAGE = bakeGround({ prep: { ...greenPrep, planet: samplePlanet('temperate', 4242) }, cell: CELL, find: false, people: peopleWith([farming(CELL)]), light: LIGHT, time: 100, turn: 0 })
const GREEN = bake(23)
const GROUNDS = [GREEN, VILLAGE, bake(31), bake(11)]

function roam(ground: Ground, world = 23, spot = 5) {
  const here = new Here()
  here.ground = ground
  const ship = { col: ground.w / 2, row: ground.rows / 2 }
  const beasts = new Beasts(here, new Puffs(), new Tracks())
  beasts.arrive(world, spot, ship)
  const [herd] = beasts.herds
  const alone: Company = { pilot: null, ship, aloft: false, fires: [] }
  const looksAt = (at: { col: number; row: number }): void => {
    Object.assign(here.view, { cx: at.col, cy: at.row })
  }
  if (herd !== undefined) {
    looksAt(herd.home)
  }
  const run = (s: number, company: Partial<Company> = {}, each: () => void = () => undefined): void => {
    for (let k = 0; k < s / DT; k++) {
      beasts.step(DT, { ...alone, ...company })
      each()
    }
  }
  return { here, beasts, herd, ship, run, looksAt }
}

const states = (b: Beasts): string => JSON.stringify(b.all.map((k) => [k.col, k.row, k.yaw, k.does, k.pose.phase]))

describe('the beasts of a world', () => {
  test('the same world has the same kinds and herds, and they live the same', () => {
    const [a, b] = [roam(GREEN), roam(GREEN)]
    a.run(40)
    b.run(40)
    expect(states(a.beasts)).toBe(states(b.beasts))
    expect(states(roam(GREEN, 24).beasts)).not.toBe(states(roam(GREEN).beasts))
  })

  test('worlds differ: one to three kinds each, every build somewhere, no two of a world alike', () => {
    const worlds = Array.from({ length: 60 }, (_, k) => kindsOf(k * 17 + 3))
    expect(new Set(worlds.map((k) => k.length))).toEqual(new Set([1, 2, 3]))
    expect(new Set(worlds.flat().map((k) => k.plan)).size).toBe(8)
    expect(new Set(worlds.flat().map((k) => k.quirk)).size).toBe(5)
    expect(worlds.every((w) => new Set(w.map((k) => k.plan)).size === w.length)).toBe(true)
  })

  test('nothing lives where no life is', () => {
    expect(roam(bake(77, false)).beasts.all).toEqual([])
    expect(roam({ ...GREEN, bears: false }).beasts.all).toEqual([])
  })

  test('there is a herd within reach of where he comes down, the young beside the old', () => {
    for (const g of GROUNDS) {
      const { herd, ship } = roam(g)
      const { many } = HABITS[herd.kind.plan]
      expect(apart(herd.home, ship)).toBeLessThan(240)
      expect(herd.beasts.length).toBeGreaterThanOrEqual(many[0])
      expect(herd.beasts.length).toBeLessThanOrEqual(many[1])
      expect(herd.beasts.some((k) => k.young)).toBe(true)
      for (const k of herd.beasts) {
        expect(k.mother === null || apart(k, k.mother) < 12).toBe(true)
      }
    }
  })
})

describe('a herd left alone', () => {
  test('it grazes, looks up, goes and lies down, and stays about its home', () => {
    const { herd, run } = roam(GREEN)
    const seen = new Set<string>()
    run(150, {}, () => herd.beasts.forEach((k) => seen.add(k.does)))
    for (const does of ['graze', 'look', 'walk', 'lie']) {
      expect(seen).toContain(does)
    }
    expect(seen).not.toContain('flee')
    expect(apart(herd.middle(), herd.home)).toBeLessThan(230)
  })

  test('its feet do not slip: a stride takes it as far as its legs reach', () => {
    const { herd, run } = roam(GREEN)
    const [who] = herd.beasts
    let [went, strides] = [0, 0]
    let last = { col: who.col, row: who.row, phase: who.pose.phase }
    run(60, {}, () => {
      went += apart(who, last)
      strides += (who.pose.phase - last.phase + 1) % 1
      last = { col: who.col, row: who.row, phase: who.pose.phase }
    })
    expect(strides).toBeGreaterThan(3)
    expect(went / strides / who.kind.built.leg).toBeGreaterThan(1.1)
    expect(went / strides / who.kind.built.leg).toBeLessThan(2.9)
  })

  test('it lives the same wherever he looks', () => {
    const [seen, far] = [roam(GREEN), roam(GREEN)]
    far.looksAt({ col: far.herd.home.col + 2000, row: far.herd.home.row })
    const from = offBy(seen.herd.middle(), -14, 0)
    seen.run(4, { pilot: from })
    far.run(4, { pilot: from })
    seen.run(20)
    far.run(20)
    expect(states(far.beasts)).toBe(states(seen.beasts))
  })
})

describe('a herd that takes fright', () => {
  test('it lifts its heads at one who comes near and runs, all of it, from one who comes nearer', () => {
    const { herd, run } = roam(GREEN)
    const at = herd.middle()
    run(1.5, { pilot: offBy(at, -90, 0) })
    expect(herd.runs).toBe(false)
    run(1.5, { pilot: offBy(at, -20, 0) })
    expect(herd.runs).toBe(true)
    expect(herd.beasts.every((k) => k.does === 'flee')).toBe(true)
  })

  test('it goes away from him as one, and comes home when he is gone', () => {
    for (const g of GROUNDS) {
      const { herd, run } = roam(g)
      const from = offBy(herd.middle(), -14, 0)
      run(3, { pilot: from })
      run(7, { pilot: from })
      expect(Math.min(...herd.beasts.map((k) => apart(k, from)))).toBeGreaterThan(30)
      const mid = herd.middle()
      expect(Math.max(...herd.beasts.map((k) => apart(k, mid)))).toBeLessThan(130)
      expect(herd.runs).toBe(false)
      const away = apart(herd.middle(), herd.home)
      let back = away
      run(100, {}, () => {
        back = Math.min(back, apart(herd.middle(), herd.home))
      })
      expect(away).toBeGreaterThan(80)
      expect(back).toBeLessThan(40)
    }
  })

  test('one who stands still is minded less than one who runs at it', () => {
    const near = (speed: number): boolean => {
      const { herd, run } = roam(GREEN)
      const at = herd.beasts.reduce((a, b) => (a.col < b.col ? a : b))
      const pilot = offBy(at, -48 * herd.nerve - speed * 0.5, 0)
      let runs = false
      run(0.5, { pilot }, () => {
        pilot.col += speed * DT
        runs ||= herd.runs
      })
      return runs
    }
    expect(near(0)).toBe(false)
    expect(near(40)).toBe(true)
  })

  test('a fire and her engine drive it off too', () => {
    const fire = roam(GREEN)
    fire.run(0.5, { fires: [offBy(fire.herd.middle(), 60, 0)] })
    expect(fire.herd.runs).toBe(true)
    const ship = roam(GREEN)
    ship.run(0.5, { aloft: true, ship: offBy(ship.herd.middle(), 80, 0) })
    expect(ship.herd.runs).toBe(true)
  })

  test('none runs through a house, into deep water or off the ground', () => {
    for (const g of GROUNDS) {
      const { herd, here, run } = roam(g)
      for (let k = 0; k < 10; k++) {
        const mid = herd.middle()
        const from = offBy(mid, Math.cos(k * 2.4) * 25, Math.sin(k * 2.4) * 25)
        run(6, { pilot: from }, () => herd.beasts.forEach((w) => {
          if (inHomes(g.hamlets, w) || here.wet(w.col, w.row) === WET.deep || here.lost(w.col, w.row)) {
            throw new Error(`${w.kind.plan} at ${w.col} ${w.row}`)
          }
        }))
      }
      expect(herd.beasts.every((k) => k.col > 0 && k.col < g.w && k.row > 0 && k.row < g.h)).toBe(true)
    }
  })
})

test('they are there when he lands, stay where they are while the ground is made anew, go with the life and come with it, and are left behind', () => {
  withWorker((worker) => {
    const { scene, go } = landing(worker)
    go(40, () => scene.phase === 'foot')
    expect(scene.beasts.herds.length).toBeGreaterThan(0)
    const [who] = scene.beasts.all
    go(3)
    const at = { col: who.col, row: who.row }
    take(scene, scene.here.ground!, false)
    expect(scene.beasts.all[0]).toBe(who)
    expect({ col: who.col, row: who.row }).toEqual(at)
    scene.here.ground = { ...scene.here.ground!, bears: false }
    scene.beasts.rebuilt(scene.ship)
    expect(scene.beasts.all).toEqual([])
    scene.here.ground = { ...scene.here.ground, bears: true }
    scene.beasts.rebuilt(scene.ship)
    expect(scene.beasts.all.length).toBeGreaterThan(0)
    leave(scene)
    expect(scene.beasts.all).toEqual([])
  })
})
