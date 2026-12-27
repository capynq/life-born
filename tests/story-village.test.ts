import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Needs } from '../src/story/flight/needs'
import { Finds, noFinds } from '../src/story/hands/finds'
import { Works } from '../src/story/hands/works'
import { noYard } from '../src/story/hands/yard/yard'
import { Puffs } from '../src/story/land/craft/puffs'
import { Shuttle } from '../src/story/land/craft/shuttle'
import { FORE } from '../src/story/land/ground/ground.constants'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import type { Ground } from '../src/story/land/ground/ground'
import { even } from '../src/story/land/footing'
import { Here, type Cell } from '../src/story/land/here'
import { Pilot } from '../src/story/land/pilot/pilot'
import { MAP } from '../src/story/land/spot'
import { Tracks } from '../src/story/land/view/tracks'
import type { Item, Thing } from '../src/story/hands/things/load'
import type { Guests } from '../src/story/village/folk/day/day'
import { Folk } from '../src/story/village/folk/folk'
import { beside } from '../src/story/land/settle'
import type { LandScene } from '../src/story/land/landScene'
import { asideOf, inHomes, inHut, overHomes, pastHomes } from '../src/story/village/homes'
import { apart } from '../src/story/village/lay/lie'
import { mannerOf } from '../src/story/village/meet/manner'
import type { People } from '../src/story/village/village'
import { samplePlanet } from '../src/surface'
import { LAND_RUNG } from '../src/surface/lifeGate'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { MODE } from '../src/systems/world/config'
import { guestsOf, keptOf, noFolk } from './helpers/storyFolk'

const prep: RigPrep = { planet: samplePlanet('temperate', 4242), cls: 'temperate', starSeed: 4242, seedIndex: 1, tempK: 288, look: { ...NEUTRAL_LOOK, life: LAND_RUNG } }
const CELLS = MAP.cols * MAP.rows
const land: People['land'] = { mode: MODE.surface, habList: [], temp: new Float32Array(CELLS).fill(0.55), area: new Float32Array(CELLS), hab: new Uint8Array(CELLS), habCells: 0 } as unknown as People['land']
const peopled = (cell: number, lean = 0): People => ({ seed: 4242, hue: 12, lean, land, villages: [{ id: 3, cell, size: 0.03, era: 1, purpose: 1 }], ruins: [] })
const at = (cell: number, people: People | null): Ground => bakeGround({ prep, cell, find: true, people, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
/* A place whose village has a field: some have none. */
const EMPTY = Array.from({ length: 12 }, (_, k) => 30 * MAP.cols + 60 + k * 4).reduce<Ground | null>((found, cell) => {
  if (found !== null) {
    return found
  }
  const empty = at(cell, null)
  return at(empty.spot, peopled(empty.spot)).hamlets.some((k) => k.plots.length > 0) ? empty : null
}, null)!
const GROUND = at(EMPTY.spot, peopled(EMPTY.spot))
const HOME = GROUND.hamlets[0]
const AWAY = { col: HOME.hearth.col, row: HOME.hearth.row + 900 }

function settled(lean: number): { folk: Folk; go: (seconds: number, with_?: Partial<Guests>) => void } {
  const here = new Here()
  here.ground = GROUND
  const folk = new Folk(here, new Tracks())
  folk.arrive(GROUND, peopled(GROUND.spot, lean))
  const go = (seconds: number, given: Partial<Guests> = {}): void => {
    for (let t = 0; t < seconds; t += 0.05) {
      folk.step(0.05, guestsOf(AWAY, given))
    }
  }
  return { folk, go }
}

/* The third nearest of them: one alone may only be passing. */
const least = (v: number[]): number => v.sort((a, b) => a - b)[2]

describe('a village on the ground', () => {
  test('stands the same each time, its houses apart and on dry land', () => {
    expect(at(EMPTY.spot, peopled(EMPTY.spot)).hamlets).toEqual(GROUND.hamlets)
    expect(HOME.huts.length).toBeGreaterThanOrEqual(5)
    for (const h of HOME.huts) {
      expect(HOME.huts.some((k) => k !== h && inHut(k, h))).toBe(false)
      expect(inHut(h, h.out)).toBe(false)
    }
  })

  test('leaves her the place where she stands when it grows', () => {
    const hut = HOME.huts[1]
    const { hamlets } = bakeGround({ prep, cell: GROUND.spot, find: false, people: peopled(EMPTY.spot), light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, stood: hut })
    expect(overHomes(GROUND.hamlets, hut)).toBe(true)
    expect(overHomes(hamlets, hut)).toBe(false)
    expect(hamlets[0].huts.length).toBeGreaterThanOrEqual(HOME.huts.length - 3)
  })

  test('has one bare stone by its fire, out of the way of the houses', () => {
    expect(HOME.stone).not.toBeNull()
    const { stone, hearth, huts } = HOME
    if (stone !== null) {
      expect(apart(stone, hearth)).toBeLessThan(45)
      expect(huts.some((k) => inHut(k, stone, 4))).toBe(false)
      expect(inHomes([HOME], stone)).toBe(true)
    }
  })

  test('is gone round and not walked through', () => {
    const [hut] = HOME.huts
    const from = { col: hut.col - 80, row: hut.row }
    expect(pastHomes([HOME], from, { col: hut.col + 80, row: hut.row })).not.toEqual({ col: hut.col + 80, row: hut.row })
  })
})

describe('where they live', () => {
  const here = new Here()
  here.ground = GROUND
  const works = new Works({ here, ship: new Shuttle(), pilot: new Pilot(), needs: new Needs(), finds: new Finds(noFinds(null)), puffs: new Puffs(), tracks: new Tracks(), yard: noYard(), water: () => null, sow: () => undefined, worldOf: () => null, folk: noFolk() })
  works.arrive(GROUND, prep, { sysId: 1, slot: 1, moon: -1, spot: GROUND.spot })

  test('he walks through no house and she comes down on none, nor on what they have sown', () => {
    for (const { col, row } of [HOME.hearth, ...HOME.huts]) {
      expect(works.blocked(col, row)).toBe(true)
      expect(works.full(col, row)).toBe(true)
    }
    expect(HOME.plots.length).toBeGreaterThan(0)
    expect(HOME.plots.every(({ col, row }) => works.full(col, row))).toBe(true)
  })

  test('she sets down a walk away from them, and has a place even where there is hardly any', () => {
    const far = (at: { col: number; row: number } | null): number => (at === null ? -1 : apart(at, HOME.hearth))
    const easy = far(asideOf(here, HOME, GROUND.trees, (c) => !works.full(c.col, c.row)))
    expect(easy).toBeGreaterThan(HOME.reach)
    expect(easy).toBeLessThan(310)
    const only = { col: HOME.hearth.col + 420, row: HOME.hearth.row }
    const hard = asideOf(here, HOME, GROUND.trees, (c) => apart(c, only) < 30)
    expect(hard === null ? -1 : apart(hard, only)).toBeLessThan(30)
    expect(hard).not.toBeNull()
  })

  test('on an islet that its village fills, with the sea all round, she still comes down clear of the fire and the houses', () => {
    const { hearth, huts, reach } = HOME
    const isle = new Here()
    isle.ground = GROUND
    isle.wet = (col, row) => (apart({ col, row }, hearth) < reach - 8 ? here.wet(col, row) : 3)
    const stands = (h: typeof HOME | undefined, good: (at: { col: number; row: number }) => boolean) => (h === undefined ? null : asideOf(isle, h, [], good))
    const at = beside({ ship: new Shuttle(), here: isle, works, villages: { beside: stands } } as unknown as LandScene, HOME)
    expect(at).not.toBeNull()
    if (at !== null) {
      expect(apart(at, hearth)).toBeGreaterThan(18)
      expect(isle.wet(at.col, at.row)).toBe(0)
      expect(huts.some((h) => inHut(h, at, 13))).toBe(false)
    }
  })

  test('they have a door each in every age, though the number of their houses stays the same', () => {
    let same = 0
    for (let id = 0; id < 12 && same < 2; id++) {
      const [one, two] = [1, 2].map((era) => {
        const people = { ...peopled(EMPTY.spot), villages: [{ id, cell: EMPTY.spot, size: 0.03, era, purpose: 0 }] }
        return { people, ground: at(EMPTY.spot, people) }
      })
      if (one.ground.hamlets[0].huts.length !== two.ground.hamlets[0].huts.length) {
        continue
      }
      same++
      const folk = new Folk(here, new Tracks())
      folk.arrive(one.ground, one.people)
      folk.arrive(two.ground, two.people)
      expect(folk.places[0].hamlet).toBe(two.ground.hamlets[0])
      expect(folk.all.every((k) => two.ground.hamlets[0].huts.includes(k.home.hut))).toBe(true)
    }
    expect(same).toBe(2)
  }, 30_000)

  test('where a town has fallen its walls lie open and black, on the ground they stood on', () => {
    const fallen = at(EMPTY.spot, { ...peopled(EMPTY.spot), villages: [], ruins: [{ id: 3, cell: EMPTY.spot, size: 0.03, era: 1, purpose: 1 }] })
    expect(fallen.hamlets).toEqual([])
    expect(fallen.ruins[0].hearth).toEqual(HOME.hearth)
    const high = (g: Ground): number => HOME.huts.reduce((sum, { col, row }) => sum + g.top[Math.round(row) * g.w + Math.round(col)] - EMPTY.top[Math.round(row) * g.w + Math.round(col)], 0)
    expect(high(fallen)).toBeLessThan(high(GROUND) * 0.4)
    const other = fallen.tones.reduce((n, tone, k) => n + (tone === EMPTY.tones[k] ? 0 : 1), 0)
    expect(other).toBeGreaterThan(1500)
  })
})

describe('its people', () => {
  test('stay out of the walls as they go about their day', () => {
    const { folk, go } = settled(0)
    let within = 0
    let seen = 0
    for (let k = 0; k < 120; k++) {
      go(0.5)
      for (const who of folk.all.filter((q) => !q.hidden)) {
        seen++
        within += HOME.huts.some((h) => inHut(h, who, -2)) && apart(who, who.home.hut.door) > 8 ? 1 : 0
      }
    }
    expect(seen).toBeGreaterThan(400)
    expect(within / seen).toBeLessThan(0.02)
  })

  test('come close or keep away by their nature', () => {
    const near = (lean: number): number => {
      const { folk, go } = settled(lean)
      const pilot = { col: HOME.hearth.col, row: HOME.hearth.row + 45 * FORE }
      go(14, { pilot })
      return least(folk.all.filter((k) => !k.hidden && !k.looks.child).map((k) => apart(k, pilot)))
    }
    expect(mannerOf(0.8, 0).near).toBeLessThan(mannerOf(-0.8, 0).near)
    expect(near(0.8)).toBeLessThan(near(-0.8) - 15)
  })

  test('who are shy fetch what is set down, are someone by it and bring something back', () => {
    const { folk, go } = settled(-0.7)
    const pilot = { col: HOME.hearth.col + 4, row: HOME.hearth.row + 60 * FORE }
    const thing: Thing = { col: pilot.col + 20, row: pilot.row, kind: 'water', shape: 0, id: -1, air: null, laid: true }
    const laid: Thing[] = [thing]
    const given: { kind: Item['kind']; far: number }[] = []
    const table: Guests['table'] = {
      get laid() {
        return laid
      },
      take: (k) => laid.splice(laid.indexOf(k), 1)[0],
      give: ({ kind }, to) => void given.push({ kind, far: apart(to, pilot) }),
      forget: () => undefined,
    }
    go(75, { pilot, table })
    expect(laid).toHaveLength(0)
    expect(folk.places[0].memory.kept.map((k) => k.role)).toEqual(['carrier'])
    expect(folk.all.filter((k) => k.role === 'carrier')).toHaveLength(1)
    expect(given).toHaveLength(1)
    expect(['jar', 'sheaf']).toContain(given[0].kind)
    expect(given[0].far).toBeLessThan(100)
    expect(folk.places[0].memory.trust).toBeGreaterThan(0)
  })

  test('lay what they bring where one can see it, though he stands behind their houses', () => {
    const here = new Here()
    here.ground = GROUND
    for (const hut of HOME.huts.slice(0, 4)) {
      const { go } = settled(-0.7)
      const pilot = { col: hut.col, row: hut.row - (hut.r + 8) * FORE }
      const laid: Thing[] = [{ col: pilot.col + 10, row: pilot.row - 6, kind: 'water', shape: 0, id: -1, air: null, laid: true }]
      const given: Cell[] = []
      go(75, { pilot, table: { laid, take: (k) => laid.splice(laid.indexOf(k), 1)[0], give: (_, to) => void given.push(to), forget: () => undefined } })
      expect(given.map((to) => here.shows(to))).toEqual([true])
    }
  }, 30_000)

  test('forget him over the thousands of years of a sleep, and all come out again in the morning', () => {
    const { folk, go } = settled(0.5)
    folk.places[0].memory.kept.push(keptOf('gardener', 1))
    folk.forget({ laid: [], take: () => { throw new Error('nothing lies here') }, give: () => undefined, forget: () => undefined })
    folk.dawn()
    expect(folk.places[0].memory.kept).toHaveLength(0)
    expect(folk.all.every((k) => k.hidden)).toBe(true)
    go(12)
    expect(folk.all.filter((k) => !k.hidden).length).toBeGreaterThan(folk.all.length / 2)
  })
})

describe('on foot', () => {
  test('one walks through a wood on the ground below it, and she does not come down in it', () => {
    const wood = bakeGround({ prep, cell: 30 * MAP.cols + 60, find: true, people: null, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
    const here = new Here()
    here.ground = wood
    const tree = wood.trees.find((k) => k.row > 60 && k.col > 40 && here.crown(k.col, k.row) > here.height(k.col, k.row) + 6 && here.wet(k.col - 14, k.row) === 0 && here.wet(k.col + 14, k.row) === 0 && Math.abs(here.height(k.col - 14, k.row) - here.height(k.col + 14, k.row)) < 4)
    expect(tree).toBeDefined()
    if (tree !== undefined) {
      expect(even(here, tree, [{ x: 0, y: 12 }], () => false)).toBe(false)
      const pilot = new Pilot()
      pilot.put({ col: tree.col - 14, row: tree.row }, { col: tree.col + 14, row: tree.row })
      for (let k = 0; k < 180 && pilot.goal !== null; k++) {
        pilot.step(1 / 60, 0, 0, here, () => false)
      }
      expect(Math.abs(pilot.col - tree.col - 14)).toBeLessThan(3)
    }
  })

  test('he gets down again from a stone he has climbed', () => {
    const flat = { ...EMPTY, w: 200, h: 200, rows: 200, floor: new Int16Array(40000), top: new Int16Array(40000), wet: new Uint8Array(40000) }
    for (let row = 90; row < 111; row++) {
      for (let col = 90; col < 111; col++) {
        flat.floor[row * 200 + col] = 14
      }
    }
    const here = new Here()
    here.ground = flat
    const pilot = new Pilot()
    pilot.put({ col: 100, row: 100 }, { col: 140, row: 100 })
    for (let k = 0; k < 240 && pilot.goal !== null; k++) {
      pilot.step(1 / 60, 0, 0, here, () => false)
    }
    expect(pilot.col).toBeGreaterThan(135)
  })
})
