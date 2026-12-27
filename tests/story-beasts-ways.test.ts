import { describe, expect, test } from 'bun:test'
import { Beasts } from '../src/story/beasts/beasts'
import type { Beast } from '../src/story/beasts/herd/beast'
import { isOpen, stands } from '../src/story/beasts/herd/footing'
import type { Herd } from '../src/story/beasts/herd/herd'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import type { Ground } from '../src/story/land/ground/ground'
import { WET } from '../src/story/land/ground/ground.constants'
import { Here, type Cell } from '../src/story/land/here'
import { Puffs } from '../src/story/land/craft/puffs'
import { Tracks } from '../src/story/land/view/tracks'
import { apart, offBy } from '../src/story/village/lay/lie'
import { samplePlanet } from '../src/surface'
import { DT } from './helpers/storyAfoot'
import { farming, greenPrep, peopleWith } from './helpers/storyGround'

const CELLS = [4775, 3300, 5210, 2801]

/* A ground of its own for each number: dry ones and wet ones, with a village on every third. */
function bake(i: number): Ground {
  const cls = i % 5 === 4 ? 'ocean' : 'temperate'
  const cell = CELLS[i % CELLS.length]
  const seed = 11 + i * 7
  return bakeGround({ prep: { ...greenPrep, planet: samplePlanet(cls, seed), cls, starSeed: seed }, cell, find: true, people: i % 3 === 0 ? peopleWith([farming(cell)]) : null, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
}

function living(ground: Ground, spot: number, world = 11 + spot * 7) {
  const here = new Here()
  here.ground = ground
  const ship = { col: ground.w / 2, row: ground.rows / 2 }
  const beasts = new Beasts(here, new Puffs(), new Tracks())
  beasts.arrive(world, spot, ship)
  const run = (s: number, pilot: () => Cell | null = () => null, each: () => void = () => undefined): void => {
    for (let k = 0; k < s / DT; k++) {
      beasts.step(DT, { pilot: pilot(), ship, aloft: false, fires: [] })
      each()
    }
  }
  /* He runs after a herd, from another side each time. */
  const chase = (herd: Herd, k: number, s: number, each?: () => void): void => {
    const pilot = offBy(herd.middle(), Math.cos(k * 2.4) * 30, Math.sin(k * 2.4) * 30)
    run(s, () => {
      const to = herd.middle()
      const far = apart(to, pilot)
      if (far > 3) {
        pilot.col += ((to.col - pilot.col) / far) * 50 * DT
        pilot.row += ((to.row - pilot.row) / far) * 50 * DT
      }
      return pilot
    }, each)
  }
  return { here, beasts, ship, run, chase, land: { here, ship, wreck: null } }
}

/* How often each swings from one side sharply to the other. */
function swings() {
  const was = new Map<Beast, { yaw: number; side: number; s: number }>()
  const n = new Map<Beast, number>()
  const see = (all: readonly Beast[]): void => all.forEach((k) => {
    const q = was.get(k) ?? { yaw: k.yaw, side: 0, s: 9 }
    const by = (k.yaw - q.yaw) / DT
    const side = Math.abs(by) > 1.2 ? Math.sign(by) : 0
    if (side !== 0 && side === -q.side && q.s < 0.6) {
      n.set(k, (n.get(k) ?? 0) + 1)
    }
    was.set(k, { yaw: k.yaw, side: side || q.side, s: side === 0 ? q.s + DT : 0 })
  })
  return { n, see }
}

const GROUNDS = Array.from({ length: 14 }, (_, k) => bake(k))

describe('over many grounds', () => {
  test('none begins where it cannot stand or cannot walk from to its herd', () => {
    let all = 0
    GROUNDS.forEach((ground, i) => {
      for (let spot = i; spot < i + 90; spot += 2) {
        const { beasts, land } = living(ground, spot)
        for (const herd of beasts.herds) {
          for (const k of herd.beasts) {
            all++
            expect([i, spot, k.id, stands(land, k), isOpen(land, k.mother ?? herd.home, k)]).toEqual([i, spot, k.id, true, true])
          }
        }
      }
    })
    expect(all).toBeGreaterThan(1000)
  }, 60000)

  test('chased and left alone none comes on bad ground or shakes, and some minutes later all are together at home again', () => {
    let sharp = 0
    let s = 0
    let herds = 0
    GROUNDS.forEach((ground, i) => {
      const { beasts, land, run, chase } = living(ground, i)
      const { n, see } = swings()
      const good = (): void => beasts.all.forEach((k) => {
        if (!stands(land, k) || k.row > ground.h) {
          throw new Error(`ground ${i}: ${k.kind.plan} ${k.id} at ${k.col} ${k.row}`)
        }
      })
      for (let k = 0; k < 6; k++) {
        beasts.herds.forEach((herd) => chase(herd, k, 4, () => {
          good()
          see(beasts.all)
        }))
      }
      const most = Math.max(0, ...n.values())
      expect(most).toBeLessThan(24 * beasts.herds.length * 0.4)
      sharp += [...n.values()].reduce((a, k) => a + k, 0)
      s += 24 * beasts.herds.length * beasts.all.length
      run(140, undefined, good)
      for (const herd of beasts.herds) {
        herds++
        const mid = herd.middle()
        const far = herd.beasts.map((k) => Math.round(Math.max(apart(k, mid), apart(k, herd.home) - 150)))
        expect([i, Math.max(...far) < 110]).toEqual([i, true])
      }
    })
    expect(sharp / s).toBeLessThan(0.12)
    expect(herds).toBeGreaterThan(20)
  }, 60000)
})

describe('water between a herd and its home', () => {
  /* Deep water round about its home, all round or but for the far side; the herd is outside of it. */
  function parted(way: boolean) {
    const life = living(bake(1), 1)
    const { beasts, land, here } = life
    const g = here.ground!
    beasts.herds.length = 1
    const [herd] = beasts.herds
    const home = { col: g.w / 2 + 230, row: g.h / 2 }
    const [far, wide] = [110, 12]
    g.wet.fill(WET.land)
    g.hamlets.length = 0
    g.floor.fill(4)
    for (let row = Math.floor(home.row - 90); row <= home.row + 90; row++) {
      for (let col = Math.floor(home.col - far); col <= home.col + far; col++) {
        const off = apart({ col, row }, home)
        if (off < far && off > far - wide && !(way && col > home.col + 60)) {
          g.wet[row * g.w + col] = WET.deep
        }
      }
    }
    beasts.rebuilt(life.ship)
    herd.home = herd.place = home
    herd.beasts.forEach((k, i) => {
      k.col = home.col - 170 + (i % 3) * 9
      k.row = home.row - 14 + i * 7
      k.sets(null)
    })
    expect(herd.beasts.every((k) => stands(land, k) && !isOpen(land, k, home))).toBe(true)
    return { ...life, herd, home }
  }

  test('they walk round it', () => {
    const { herd, home, run } = parted(true)
    run(110)
    expect(herd.home).toBe(home)
    expect(Math.max(...herd.beasts.map((k) => apart(k, home)))).toBeLessThan(98)
  }, 20000)

  test('where none leads round it they live where they are, together', () => {
    const { herd, home, run } = parted(false)
    run(150)
    expect(apart(herd.home, home)).toBeGreaterThan(105)
    expect(Math.max(...herd.beasts.map((k) => apart(k, herd.home)))).toBeLessThan(150)
    expect(Math.max(...herd.beasts.map((k) => apart(k, herd.middle())))).toBeLessThan(80)
  }, 20000)
})

describe('one that is where none can be', () => {
  test('it makes for the nearest good ground and is with the others again', () => {
    const { beasts, land, here, run } = living(bake(0), 0)
    const g = here.ground!
    const [herd] = beasts.herds
    const [who] = herd.beasts
    let deep: Cell | null = null
    for (let r = 60; r < 400 && deep === null; r += 4) {
      for (let k = 0; k < 40 && deep === null; k++) {
        const at = offBy(herd.home, Math.cos(k) * r, Math.sin(k) * r)
        deep = at.col > 40 && at.row > 60 && at.col < g.w - 40 && at.row < g.rows - 40 && here.wet(at.col, at.row) === WET.deep ? at : null
      }
    }
    who.col = deep!.col
    who.row = deep!.row
    expect(stands(land, who)).toBe(false)
    run(20)
    expect(stands(land, who)).toBe(true)
    run(100)
    expect(apart(who, herd.middle())).toBeLessThan(110)
  })
})

describe('when the ground is made anew', () => {
  test('only one whose place is gone is put elsewhere, near by', () => {
    const { beasts, land, here, ship, run } = living(bake(1), 1)
    run(5)
    const was = beasts.all.map((k) => ({ who: k, col: k.col, row: k.row }))
    const g = here.ground!
    const [one] = beasts.all
    const wet = g.wet.slice()
    for (let r = Math.floor(one.row) - 2; r <= one.row + 3; r++) {
      wet.fill(WET.deep, r * g.w + Math.floor(one.col) - 2, r * g.w + Math.floor(one.col) + 4)
    }
    here.ground = { ...g, wet }
    const gone = was.filter((k) => !stands(land, k)).map((k) => k.who)
    expect(gone).toContain(one)
    expect(gone.length).toBeLessThan(was.length)
    beasts.rebuilt(ship)
    expect(beasts.all).toEqual(was.map((k) => k.who))
    for (const { who, ...at } of was) {
      expect(stands(land, who)).toBe(true)
      expect(apart(who, at) > 0).toBe(gone.includes(who))
      expect(apart(who, at)).toBeLessThan(25)
    }
  })

  test('those that were on their way go on with their lives within a few seconds, and so does the herd', () => {
    let walkers = 0
    for (const ground of GROUNDS.slice(0, 6)) {
      const { beasts, here, ship, run } = living(ground, 1)
      const walks = () => beasts.all.filter((k) => k.does === 'walk' && k.goal !== null)
      for (let s = 0; s < 200 && walks().length < 3; s++) {
        run(1)
      }
      const were = walks()
      walkers += were.length
      here.ground = { ...ground }
      beasts.rebuilt(ship)
      const stood = new Map(were.map((k) => [k, 0]))
      run(20, undefined, () => were.forEach((k) => {
        stood.set(k, k.does === 'walk' && k.speed < 0.5 ? stood.get(k)! + DT : 0)
        expect(stood.get(k)).toBeLessThan(5)
      }))
    }
    expect(walkers).toBeGreaterThan(10)
  })

  test('a herd waits no longer for a way that nobody looks for any more', () => {
    const { beasts, here, ship } = living(bake(1), 1)
    const [herd] = beasts.herds
    Reflect.set(herd, 'next', { place: herd.home, drinks: false })
    Reflect.set(herd, 'road', { corners: null })
    here.ground = { ...here.ground! }
    beasts.rebuilt(ship)
    expect([Reflect.get(herd, 'next'), Reflect.get(herd, 'road')]).toEqual([null, null])
  })

  test('a herd whose home is no pasture any more lives beside it', () => {
    const { beasts, here, ship } = living(bake(1), 1)
    const [herd] = beasts.herds
    const g = here.ground!
    const wet = g.wet.slice()
    const { col, row } = herd.home
    for (let r = Math.floor(row) - 4; r <= row + 4; r++) {
      wet.fill(WET.shallow, r * g.w + Math.floor(col) - 4, r * g.w + Math.floor(col) + 5)
    }
    here.ground = { ...g, wet }
    beasts.rebuilt(ship)
    expect(here.wet(herd.home.col, herd.home.row)).toBe(0)
    expect(apart(herd.home, { col, row })).toBeLessThan(80)
  })
})
