import { describe, expect, test } from 'bun:test'
import { MAT_AT } from '../src/render/closer/light/lut'
import { M } from '../src/render/closer/mats.constants'
import { Screen } from '../src/story/base/screen'
import { Needs } from '../src/story/flight/needs'
import { aged, Finds, noFinds } from '../src/story/hands/finds'
import { NO_ID } from '../src/story/hands/things/load'
import { Works } from '../src/story/hands/works'
import { noYard } from '../src/story/hands/yard/yard'
import { Puffs } from '../src/story/land/craft/puffs'
import { Shuttle } from '../src/story/land/craft/shuttle'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import type { Ground } from '../src/story/land/ground/ground'
import { FORE } from '../src/story/land/ground/ground.constants'
import { Here, type Cell } from '../src/story/land/here'
import { Pilot } from '../src/story/land/pilot/pilot'
import { MAP } from '../src/story/land/spot'
import { Tracks } from '../src/story/land/view/tracks'
import { IRON, NO, NO_SIGN } from '../src/story/village/folk/folk.constants'
import { paintPerson } from '../src/story/village/folk/paintPerson'
import type { Person } from '../src/story/village/folk/person'
import { Giftbook, withKin, type Given } from '../src/story/village/gifts'
import { apart, cellOf } from '../src/story/village/lay/lie'
import { clearOf } from '../src/story/village/lay/plot'
import { roomFor, type Kin } from '../src/story/village/roles/role'
import type { Hamlet, Rooted, Village } from '../src/story/village/village'
import { BED, WELL } from '../src/story/village/village.constants'
import { samplePlanet } from '../src/surface'
import { farming, greenPrep, landing, peopleWith, quietNews, withWorker } from './helpers/storyGround'
import { keptOf, kinOf, noFolk, tableOf } from './helpers/storyFolk'
import { FIRE, HOME, KEY, living, PEOPLE, pilot, SHY, SPOT, thing } from './helpers/storyVillage'

const gifts = (water: number, green: number, iron = 0): Given => ({ [KEY]: { ...kinOf({ carrier: water }), ...kinOf({ gardener: green }, 30), ...kinOf({ smith: iron }, 60) } })
const rooted = ({ id, hearth, keepsakes }: Hamlet): Rooted => ({ id, hearth, keepsakes })

interface Site {
  cell: number
  seed: number
  era: number
}

const HERE: Site = { cell: SPOT, seed: 4242, era: 1 }
/* Places where houses once jumped, or the garden grew over the well. */
const HARD: Site[] = [0, 2, 5, 22].map((k) => ({ cell: (18 + ((k * 7) % 28)) * MAP.cols + ((k * 37) % MAP.cols), seed: 4242 + (k % 6) * 31, era: k % 3 }))

function bake(site: Site, given?: Given, over: { town?: Partial<Village>; known?: Rooted[]; stood?: Cell; ruins?: Village[]; none?: boolean } = {}): Ground {
  const town = farming(site.cell, { size: 0.01, era: site.era, ...over.town })
  return bakeGround({ prep: { ...greenPrep, planet: samplePlanet('temperate', site.seed) }, cell: site.cell, find: false, people: peopleWith(over.none === true ? [] : [town], over.ruins ?? []), light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, given, known: over.known, stood: over.stood })
}

const whole = (h: Hamlet) => {
  const { well, garden } = h.keepsakes ?? { well: null, garden: null }
  if (well === null || garden === null) {
    throw new Error('no room for them')
  }
  return { well, garden }
}

/* What stands and grows there leaves both free. */
function expectFree({ hamlets: [h], trees, stones }: Ground): void {
  const { well, garden } = whole(h)
  expect(clearOf(garden, well, well.r + 2)).toBe(true)
  expect(h.huts.every((k) => apart(k, well) > k.r + well.r && clearOf(garden, k, k.r) && clearOf(garden, k.out, 1))).toBe(true)
  expect(h.plots.every((p) => clearOf(p, well, well.r) && clearOf(p, garden, garden.wide))).toBe(true)
  expect(h.stone === null || (apart(h.stone, well) > well.r + 6 && clearOf(garden, h.stone, 5))).toBe(true)
  expect(trees.every((k) => apart(k, well) > well.r + 3 && clearOf(garden, k, 3))).toBe(true)
  expect(stones.every((k) => apart(k, well) > well.r + 3 && clearOf(garden, k, 3))).toBe(true)
}

describe('a village with a well and a garden', () => {
  const RICH = bake(HERE, gifts(1, 1, 1))
  const { well, garden } = whole(RICH.hamlets[0])

  test('stands as it stood when its land is made anew, though it is given more, and they never grow over anything', () => {
    for (const site of HARD) {
      let last = bake(site, gifts(1, 1))
      expectFree(last)
      const first = last.hamlets[0]
      for (const [given, size] of [[gifts(1, 1), 0.01], [gifts(4, 9), 0.01], [gifts(4, 9), 0.05], [gifts(4, 9), 0.05]] as const) {
        const was = last.hamlets[0]
        last = bake(site, given, { known: [rooted(was)], town: { size } })
        expectFree(last)
        const [now] = last.hamlets
        if (now.huts.length === was.huts.length) {
          /* A larger one may ask for more houses than there is room for. */
          const same = (h: Hamlet) => ({ ...h, keepsakes: undefined, stands: h.stands.filter((k) => k !== null) })
          expect(same(now)).toEqual(same(was))
        }
        expect(whole(now).garden.long).toBeGreaterThanOrEqual(whole(was).garden.long)
      }
      const [a, b] = [whole(first), whole(last.hamlets[0])]
      expect([b.well.col, b.well.row, b.garden.col, b.garden.row]).toEqual([a.well.col, a.well.row, a.garden.col, a.garden.row])
      expect(b.well.r).toBeGreaterThan(a.well.r)
    }
  }, 60_000)

  test('its garden grows no farther than the houses let it', () => {
    const h = RICH.hamlets[0]
    const far = { col: h.huts[0].col, row: h.huts[0].row + (h.huts[0].r + BED.wide + 6) * FORE }
    const kept = { well: null, garden: { ...garden, ...far, turn: 0 }, forge: null, iron: 0 }
    const [now] = bake(HERE, gifts(0, 9), { known: [{ ...rooted(h), keepsakes: kept }] }).hamlets
    const bed = now.keepsakes?.garden
    expect(bed).toMatchObject(far)
    expect(bed?.long ?? 99).toBeLessThan(BED.long + (BED.most - 1) * BED.more)
    expect(now.huts.every((k) => bed != null && clearOf(bed, k, k.r))).toBe(true)
  })

  test('has no field and no stone where they are, wherever those were to go', () => {
    const even = { ...HERE, cell: SPOT + 1 }
    const [h] = bake(even, gifts(1, 1, 1)).hamlets
    const { plots: [field], stone } = h
    if (field === undefined || stone === null) {
      throw new Error('nothing to stand on')
    }
    for (const at of [field, stone]) {
      const known = { ...rooted(h), keepsakes: { well: null, forge: null, iron: 0, garden: { ...garden, col: at.col, row: at.row } } }
      const now = bake(even, undefined, { known: [known] })
      const bed = now.hamlets[0].keepsakes?.garden
      expect(bed).toMatchObject({ col: at.col, row: at.row })
      expect(now.hamlets[0].plots.every((p) => bed != null && clearOf(p, bed, bed.wide))).toBe(true)
      expect(now.hamlets[0].stone === null || (bed != null && clearOf(bed, now.hamlets[0].stone, 5))).toBe(true)
    }
  })

  test('has neither where she stands, and she comes down on neither', () => {
    const stood = { col: well.col, row: well.row }
    const known = [{ id: 3, hearth: RICH.hamlets[0].hearth, keepsakes: undefined }]
    const [h] = bake(HERE, gifts(1, 1), { stood, known }).hamlets
    expect(h.hearth).toEqual(known[0].hearth)
    const moved = whole(h)
    expect(apart(moved.well, stood)).toBeGreaterThan(WELL.berth)
    expect(apart(moved.garden, stood)).toBeGreaterThan(WELL.berth + moved.garden.long)
    const here = new Here()
    here.ground = RICH
    const works = new Works({ here, ship: new Shuttle(), pilot: new Pilot(), needs: new Needs(), finds: new Finds(noFinds(null)), puffs: new Puffs(), tracks: new Tracks(), yard: noYard(), water: () => null, sow: () => undefined, worldOf: () => null, folk: noFolk() })
    here.ground = { ...RICH, hamlets: RICH.hamlets.map((h) => ({ ...h, hearth: { col: -900, row: -900 }, huts: [], plots: [], stone: null })) }
    works.arrive(here.ground, greenPrep, { sysId: 1, slot: 1, moon: -1, spot: SPOT })
    expect([well, garden].map(({ col, row }) => works.full(col, row))).toEqual([true, true])
    here.ground.hamlets.forEach((h) => { h.keepsakes = undefined })
    works.rebuilt(here.ground.hamlets)
    expect([well, garden].map(({ col, row }) => works.full(col, row))).toEqual([false, false])
  })

  test('has them made anew where the water took them, and about its new fire when it moves', () => {
    const [h] = RICH.hamlets
    const sea = Array.from({ length: RICH.wet.length }, (_, c) => c).filter((c) => RICH.wet[c] > 1).map((c) => ({ col: c % RICH.w, row: Math.floor(c / RICH.w) })).sort((a, b) => apart(a, h.hearth) - apart(b, h.hearth))[0]
    expect(sea).toBeDefined()
    const drowned = { iron: 0, forge: null, well: { ...well, ...sea }, garden: { ...garden, ...sea } }
    const again = whole(bake(HERE, gifts(1, 1), { known: [{ ...rooted(h), keepsakes: drowned }] }).hamlets[0])
    expect([again.well.col, again.garden.col]).toEqual([well.col, garden.col])
    const [gone] = bake(HERE, gifts(1, 1), { known: [{ id: 3, hearth: sea, keepsakes: h.keepsakes }] }).hamlets
    expect(apart(gone.hearth, sea)).toBeGreaterThan(5)
    const two = whole(gone)
    for (const k of [two.well, two.garden]) {
      expect(apart(k, gone.hearth)).toBeLessThan(BED.to + 1)
      expect(RICH.wet[cellOf(RICH, k.col, k.row)]).toBe(0)
    }
  })

  test('that fell keeps the ring and the water of its well and no garden; where others live there by now it is theirs', () => {
    const town = farming(SPOT, { size: 0.01 })
    const fallen = bake(HERE, gifts(1, 1), { none: true, ruins: [town] })
    const ring = fallen.ruins[0].keepsakes?.well
    expect(ring).toEqual(well)
    const tones = new Set<number>()
    for (let j = -well.r; j <= well.r; j++) {
      for (let i = -well.r; i <= well.r; i++) {
        tones.add(fallen.tones[cellOf(fallen, well.col + i, well.row + j * FORE - WELL.wall)] >>> MAT_AT)
      }
    }
    expect(tones.has(M.shallow) || tones.has(M.deep)).toBe(true)
    expect(tones.has(M.stoneB)).toBe(true)
    const both = bake(HERE, gifts(1, 1), { ruins: [{ ...town, cell: SPOT + 3 }] })
    expect(both.ruins).toHaveLength(1)
    expect(both.hamlets[0].keepsakes?.well).not.toBeNull()
    expect(both.ruins[0].keepsakes).toBeUndefined()
  })
})

/* A new page, or a new star: all that is left is what was saved. */
const reloaded = (book: Giftbook): Finds => new Finds(structuredClone(new Finds({ ...noFinds(null), ...book.state }).state))

describe('a gift', () => {
  test('counts from the moment one of them takes it up, and he is a carrier still after a reload', () => {
    const book = new Giftbook()
    const { folk, go } = living(book, SHY)
    const { table } = tableOf([thing('water')])
    go(60, { pilot, table }, () => folk.all.some((k) => k.role !== null))
    const who = folk.all.find((k) => k.role === 'carrier')
    expect(who).toBeDefined()
    expect(book.given).toEqual({})
    const kept = reloaded(book).gifts
    const { folk: later } = living(kept)
    expect(later.all.filter((k) => k.role !== null).map(({ id, role }) => [id, role])).toEqual([[who?.id ?? -1, 'carrier']])
    expect(later.places[0].memory.trust).toBeGreaterThan(0.3)
    kept.age()
    expect(kept.given).toEqual({ [KEY]: { [who?.id ?? -1]: 'carrier' } })
    expect(living(kept).folk.all.filter((k) => k.role === 'carrier').map((k) => k.id)).toEqual([who?.id ?? -1])
  })

  test('is one of a village when she comes back over the years, and nothing changes where none was', () => {
    const book = new Giftbook({ [KEY]: { 1: 'carrier' } })
    book.freshOf(KEY).push(keptOf('smith', 5))
    const then = { ...noFinds(null), ...book.state }
    expect(aged(then)).toEqual({ ...noFinds(null), given: { [KEY]: { 1: 'carrier', 5: 'smith' } } })
    expect('fresh' in then).toBe(true)
    /* Whom they thanked before is long ago: the next thing is thanked for as any other. */
    expect(aged({ ...then, thanked: { [KEY]: 1 } })).toEqual(aged(then))
    const { fresh: _, ...asked } = then
    expect(aged({ ...asked, thanked: { [KEY]: 1 } })).toEqual(asked)
    const none = noFinds(null)
    expect(aged(none)).toBe(none)
  })

  test('is theirs until he has it back in his hands, and then no more', () => {
    const { folk: some } = living(new Giftbook())
    const by = some.all.find((k) => !k.looks.child)?.id ?? -1
    const book = new Giftbook({}, { [KEY]: [keptOf('smith', by)] })
    const { folk, go } = living(book)
    const { given: back, table } = tableOf()
    const who = folk.all.find((k) => k.id === by) as Person
    const ask = (until: () => boolean): void => {
      folk.ask(who)
      go(40, { pilot, table }, until)
    }
    expect(who.role).toBe('smith')
    ask(() => who.bears?.kind === 'iron')
    folk.dawn()
    expect([who.role, who.bears]).toEqual(['smith', null])
    go(15, {})
    ask(() => back.length > 0)
    expect(back.map((k) => k.kind)).toEqual(['iron'])
    expect(who.role).toBeNull()
    expect('fresh' in book.state).toBe(false)
    go(3, { pilot, table })
    ask(() => back.length > 1)
    expect(back).toHaveLength(1)
  })

  test('is not lost in the air, nor before their feet when he falls asleep', () => {
    const book = new Giftbook()
    const { folk, go } = living(book)
    const iron = { kind: 'iron', shape: 1, id: 9 } as const
    go(20, { pilot, bears: iron }, () => folk.waits(iron) !== null)
    const him = { ...(folk.waits(iron)?.at ?? pilot) }
    go(0.05, { pilot: him, bears: iron })
    expect(folk.take(iron, him, { x: him.col, y: him.row })).toBe(true)
    const more = tableOf([thing('green'), thing('water', 600)])
    folk.forget(more.table)
    expect(Object.values(book.given[KEY]).sort()).toEqual(['carrier', 'smith'])
    expect(more.table.laid).toHaveLength(0)
    expect('fresh' in book.state).toBe(false)
  })

  test('handed back has no number any more: another piece may bear it on this ground', () => {
    const { folk, go } = living(new Giftbook())
    const { table, given: back } = tableOf()
    const iron = { kind: 'iron', shape: 1, id: 9 } as const
    go(20, { pilot, bears: iron, table }, () => folk.waits(iron) !== null)
    const who = folk.waits(iron)?.at as Person
    expect(folk.take(iron, who, { x: who.col, y: who.row })).toBe(true)
    go(3, { pilot, table })
    folk.ask(who)
    go(60, { pilot, table }, () => back.some((k) => k.kind === 'iron'))
    expect(back.filter((k) => k.kind === 'iron').map((k) => [k.shape, k.id])).toEqual([[1, NO_ID]])
  })

  test('they have no use for lies there still after a nap', () => {
    const { folk } = living(new Giftbook())
    const smiths = folk.all.filter((k) => !k.looks.child).slice(0, roomFor(HOME.hamlets[0].huts.length)).map((k) => [k.id, 'smith' as const])
    const book = new Giftbook({ [KEY]: Object.fromEntries(smiths) })
    const { folk: full } = living(book)
    const laid = [thing('iron')]
    let gone = 0
    full.forget({ ...tableOf(laid).table, forget: () => gone++ })
    expect([laid.length, gone]).toEqual([1, 1])
    expect(Object.values(book.given[KEY])).toEqual(smiths.map(() => 'smith'))
  })

  test('still in the air is theirs when he flies off, and when their village moves', () => {
    for (const goes of ['away', 'moved'] as const) {
      const book = new Giftbook()
      const { folk, go } = living(book)
      const iron = { kind: 'iron', shape: 1, id: 9 } as const
      go(20, { pilot, bears: iron }, () => folk.waits(iron) !== null)
      const him = { ...(folk.waits(iron)?.at ?? pilot) }
      go(0.05, { pilot: him, bears: iron })
      expect(folk.take(iron, him, { x: him.col, y: him.row })).toBe(true)
      if (goes === 'away') {
        folk.leave()
      } else {
        folk.arrive({ ...HOME, hamlets: [{ ...HOME.hamlets[0], hearth: { col: FIRE.col + 20, row: FIRE.row } }] }, PEOPLE)
        expect(folk.all.filter((k) => k.role === 'smith')).toHaveLength(1)
      }
      expect(book.state.fresh?.[KEY].map((k) => k.role)).toEqual(['smith'])
    }
  })

  test('has room in a village that has shrunk, whose craftsmen are gone', () => {
    const book = new Giftbook({ [KEY]: kinOf({ smith: 9 }, 100) })
    const { folk } = living(book)
    expect(folk.places[0].giving.makes({ kind: 'iron' })).toBe('smith')
  })

  test('for the one who fetches his thanks makes him someone too, and the next one brings thanks', () => {
    const { folk, go } = living(new Giftbook())
    const { table, given } = tableOf()
    const iron = { kind: 'iron', shape: 1, id: 9 } as const
    const water = { kind: 'water', shape: 0, id: NO_ID } as const
    go(20, { pilot, bears: iron, table }, () => folk.waits(iron) !== null)
    const first = folk.waits(iron)?.at ?? pilot
    folk.take(iron, first, { x: first.col, y: first.row })
    const fetching = (): Person | undefined => folk.all.find((k) => k.called && k.role === null && k.todo.some((q) => q.does === 'inside') && !k.hidden && folk.places[0].giving.flight === null)
    go(20, { pilot, table }, () => fetching() !== undefined)
    const who = fetching() as Person
    go(0.05, { pilot: { col: who.col + 4, row: who.row + 3 }, bears: water, aims: who, table })
    expect(folk.take(water, who, { x: who.col, y: who.row })).toBe(true)
    go(90, { pilot, table })
    expect(who.role).toBe('carrier')
    expect(given.length).toBeGreaterThan(0)
    const more = given.length
    const { giving } = folk.places[0]
    const green = { kind: 'green', shape: 0, id: NO_ID } as const
    go(20, { pilot, bears: green, table }, () => folk.waits(green) !== null)
    const last = folk.waits(green)?.at ?? pilot
    expect(giving.makes(green)).not.toBeNull()
    expect(folk.take(green, last, { x: last.col, y: last.row })).toBe(true)
    go(90, { pilot, table })
    expect(given.length).toBeGreaterThan(more)
  })
})

test('the land made anew knows where well and garden are, and the ages of the sleep know what was given', () => {
  withWorker((worker) => {
    const { scene, says, go, desk } = landing(worker)
    go(40, () => scene.phase === 'foot')
    const spot = scene.here.ground?.spot ?? -1
    const { finds } = scene.ports
    const give = (more: Kin): void => void (finds.gifts.given = withKin(finds.gifts.given, KEY, more))
    give(kinOf({ carrier: 1, gardener: 1 }))
    says.news = quietNews({ people: peopleWith([farming(spot)]), peopled: true, lived: true })
    scene.afoot.send(null)
    go(20, () => scene.phase === 'aboard')
    go(4)
    const were = scene.here.ground?.hamlets[0].keepsakes
    expect(were?.well).toBeDefined()
    give(kinOf({ carrier: 2 }, 10))
    let ages: unknown
    for (let k = 0; k < 120; k++) {
      ages = desk.asked.filter((q) => q.kind === 'ages').at(-1)?.given ?? ages
      desk.answer()
      scene.step(1 / 30)
    }
    const last = desk.grounds.at(-1)
    expect(last?.known?.map((k) => k.keepsakes)).toEqual([were])
    expect(last?.given).toBe(finds.gifts.given)
    expect(ages).toBe(finds.gifts.given)
    const now = scene.here.ground?.hamlets[0].keepsakes
    expect(now?.well).toMatchObject({ col: were?.well?.col, row: were?.well?.row })
    expect(now?.well?.r ?? 0).toBeGreaterThan(were?.well?.r ?? 99)
  })
})

describe('one of them', () => {
  const { here, folk } = living(new Giftbook())
  const who = folk.all.find((k) => !k.looks.child) as Person
  const drawn = (over: Partial<Person>): Set<string> => {
    Object.assign(who, { hidden: false, refuses: 0, load: null, waves: false, col: FIRE.col + 20, row: FIRE.row + 30 }, over)
    const p = new Screen()
    p.size(80, 80, false)
    Object.assign(here.view, { cx: who.col, cy: who.row, sx: 40, sy: 50, z: 1 })
    paintPerson(p, who, here, 0)
    const seen = new Set<string>()
    for (let o = 0; o < p.px.length; o += 4) {
      seen.add(p.px.slice(o, o + 3).join())
    }
    return seen
  }

  test('who refuses has the sign of no over his head, once he has looked at it', () => {
    const { w, r } = NO_SIGN.inks
    expect(drawn({}).has(r.join())).toBe(false)
    expect(drawn({ refuses: NO.lasts - NO.looks / 2 }).has(r.join())).toBe(false)
    const says = drawn({ refuses: NO.lasts - NO.looks * 1.5 })
    expect([w, r].every((k) => says.has(k.join()))).toBe(true)
  })

  test('works with a blade of his iron, as many of them as it was enough for', () => {
    const blade = IRON.blade.join()
    const hamlet = { ...who.home.hamlet }
    who.home = { ...who.home, hamlet }
    expect(drawn({ load: 'hoe', does: 'hoe' }).has(blade)).toBe(false)
    hamlet.keepsakes = { well: null, garden: null, forge: null, iron: Math.floor(who.id / IRON.each) + 1 }
    expect(drawn({ load: 'hoe', does: 'hoe' }).has(blade)).toBe(true)
    hamlet.keepsakes = { ...hamlet.keepsakes, iron: Math.floor(who.id / IRON.each) }
    expect(drawn({ load: 'hoe', does: 'hoe' }).has(blade)).toBe(false)
  })
})
