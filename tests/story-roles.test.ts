import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import type { Item } from '../src/story/hands/things/load'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { FORE } from '../src/story/land/ground/ground.constants'
import { Here } from '../src/story/land/here'
import { MAP } from '../src/story/land/spot'
import { Tracks } from '../src/story/land/view/tracks'
import { Folk } from '../src/story/village/folk/folk'
import { paintPerson } from '../src/story/village/folk/paintPerson'
import type { Person } from '../src/story/village/folk/person'
import { Giftbook } from '../src/story/village/gifts'
import { inHut } from '../src/story/village/homes'
import { hurtBy } from '../src/story/force/hurt'
import { FolkAnswers } from '../src/story/village/meet/answers'
import { apart } from '../src/story/village/lay/lie'
import { greened } from '../src/story/village/roles/greening'
import { roomFor, type Role } from '../src/story/village/roles/role'
import { HAND, LEATHER, PAIL, STRAWS } from '../src/story/village/roles/roles.constants'
import { guestsOf } from './helpers/storyFolk'
import { STONE } from '../src/story/village/village.constants'
import { farming, greenPrep, peopleWith } from './helpers/storyGround'

const SPOT = 30 * MAP.cols + 60
const PEOPLE = peopleWith([farming(SPOT)])
const bake = () => bakeGround({ prep: greenPrep, cell: SPOT, find: false, people: PEOPLE, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
const DT = 1 / 60
const KEY = '4242:3'
const IRON: Item = { kind: 'iron', shape: 1, id: 4 }
const WATER: Item = { kind: 'water', shape: 0, id: -1 }
const GREEN: Item = { kind: 'green', shape: 0, id: -1 }

/* He walks into a village with something in his arms. */
function visit(bears: Item | null, { book = new Giftbook(), lean = 0 } = {}) {
  const ground = bake()
  const here = new Here()
  here.ground = ground
  const folk = new Folk(here, new Tracks(), book)
  folk.arrive(ground, { ...PEOPLE, lean })
  const [home] = ground.hamlets
  const guests = guestsOf({ col: home.hearth.col, row: home.hearth.row + 900 }, { bears, pilot: { col: home.hearth.col + 6, row: home.hearth.row + 40 * FORE } })
  const go = (seconds: number, until: () => boolean = () => false): number => {
    let t = 0
    for (; t < seconds && !until(); t += DT) {
      folk.step(DT, guests)
    }
    return t
  }
  const waits = (item: Item): Person | null => folk.all.find((k) => k === folk.waits(item)?.at) ?? null
  /* He steps up to the one who waits for him and holds it out. */
  const give = (item: Item): Person => {
    guests.bears = item
    go(20, () => waits(item) !== null)
    const who = waits(item)
    if (who === null) {
      throw new Error('no one waits for him')
    }
    guests.pilot = { col: who.col - 16, row: who.row }
    go(0.3)
    expect(folk.take(item, guests.pilot, { x: guests.pilot.col, y: guests.pilot.row - 20 })).toBe(true)
    guests.bears = null
    return who
  }
  return { ground, folk, guests, go, waits, give, home, place: folk.places[0] }
}

/* So many of those who live there, none of them a child, are that already. */
const bookOf = (role: Role, n: number): Giftbook => new Giftbook({ [KEY]: Object.fromEntries(visit(null).folk.all.filter((k) => !k.looks.child).slice(-n).map((k) => [k.id, role])) })

describe('with something in his arms', () => {
  test('the nearest of them turns to him and waits, and no one for empty hands, a piece of hers or among shy ones', () => {
    const { go, waits, guests } = visit(IRON)
    go(20, () => waits(IRON) !== null)
    const who = waits(IRON)
    expect(who).not.toBeNull()
    if (who !== null && guests.pilot !== null) {
      guests.pilot = { col: who.col - 20, row: who.row }
      go(0.4)
      const at = { col: who.col, row: who.row }
      go(3)
      expect(waits(IRON)).toBe(who)
      expect(apart(who, at)).toBeLessThan(1)
      expect([who.face, who.left]).toEqual(['side', true])
    }
    guests.bears = null
    go(0.1)
    expect(waits(IRON)).toBeNull()
    guests.bears = { kind: 'jar', shape: 0, id: 990 }
    go(0.1)
    expect(waits(IRON)).toBeNull()
    const shy = visit(IRON, { lean: -0.7 })
    shy.go(10)
    expect(shy.waits(IRON)).toBeNull()
  })

  test('one press makes him someone, and he is up in the air in less than half a second', () => {
    for (const [item, role] of [[IRON, 'smith'], [WATER, 'carrier'], [GREEN, 'carrier']] as const) {
      const { go, give } = visit(null)
      const who = give(item)
      expect(who.role).toBeNull()
      expect(go(2, () => who.hop.up > 3)).toBeLessThan(0.5)
      expect(who.role).toBe(role)
      expect(who.hop.lit).toBeGreaterThan(0)
    }
  })

  test('others run up and hop with him, and one of them brings something for it', () => {
    const { folk, give, go, guests } = visit(null)
    const given: string[] = []
    guests.table = { ...guests.table, give: ({ kind }) => void given.push(kind) }
    const who = give(WATER)
    const up = new Set<Person>()
    go(6, () => {
      folk.all.filter((k) => k !== who && k.hop.up > 2).forEach((k) => up.add(k))
      return false
    })
    expect(up.size).toBeGreaterThanOrEqual(2)
    go(40, () => given.length > 0)
    expect(['jar', 'sheaf']).toContain(given[0])
  })

  test('they stand in a half ring, a step from each other, and hide neither of the two', () => {
    for (const lean of [0, 0.5, 1]) {
      const { folk, give, go, guests } = visit(null, { lean })
      const who = give(IRON)
      const came = new Map<Person, { col: number; row: number }>()
      go(2.6, () => {
        folk.all.filter((k) => k !== who && k.hop.up > 2 && !came.has(k)).forEach((k) => came.set(k, { col: k.col, row: k.row }))
        return false
      })
      const at = [...came.values()]
      expect(at.length).toBeGreaterThanOrEqual(2)
      const two = [who, guests.pilot ?? who]
      expect(at.filter((k) => two.some((q) => Math.abs(k.col - q.col) < 7 && k.row > q.row - 3 && k.row - q.row < 14))).toEqual([])
      expect(at.every((k) => at.every((q) => q === k || apart(k, q) > 13))).toBe(true)
    }
  })

  test('and nobody who comes to look takes his place where the smith is at work', () => {
    const { place, home, guests } = visit(null, { lean: 0.6 })
    const { greeting, manner, folk } = place
    const him = { col: home.hearth.col, row: home.hearth.row + 70 * FORE }
    const smith = folk[0]
    Object.assign(smith, { role: 'smith', col: him.col, row: him.row - manner.near * FORE })
    let seats = 0
    for (let k = 0; k < 400; k++) {
      greeting.step(0.1, folk, him, manner)
      for (const who of folk.filter((q) => q !== smith)) {
        const answer = greeting.answer(0.1, who, him, manner)
        if (answer !== null && answer !== 'look' && apart(who, him) > manner.near) {
          seats++
          expect(apart(answer.to, smith)).toBeGreaterThan(23)
        }
      }
    }
    expect([seats > 20, guests.aloft]).toEqual([true, false])
  })

  test('a village has room for a few of each, and then shakes its head', () => {
    const { home, folk, go, waits, guests } = visit(null)
    const book = bookOf('smith', roomFor(home.huts.length))
    const full = visit(IRON, { book })
    full.go(20, () => full.waits(IRON) !== null)
    expect(full.folk.waits(IRON)?.role).toBeNull()
    const who = full.waits(IRON) as Person
    full.guests.pilot = { col: who.col - 16, row: who.row }
    full.go(0.3)
    expect(full.folk.take(IRON, full.guests.pilot, { x: 0, y: 0 })).toBe(false)
    expect(who.refuses).toBeGreaterThan(0)
    expect(who.role).toBeNull()
    expect(full.folk.waits(WATER)?.role).toBe('carrier')
    guests.bears = IRON
    go(20, () => waits(IRON) !== null)
    expect(folk.waits(IRON)?.role).toBe('smith')
  })

  test('from farther off, and among shy ones, it is for the nearest it makes someone of, and for no one where they have enough', () => {
    const { folk, home, place } = visit(null)
    const from = { col: home.hearth.col, row: home.hearth.row + 60 }
    const far = folk.wouldTake(IRON, from, 400)
    const free = place.folk.filter((k) => !k.looks.child && !k.hidden)
    expect(far?.role).toBe('smith')
    expect(apart(far?.at ?? from, from)).toBe(Math.min(...free.map((k) => apart(k, from))))
    expect(folk.wouldTake({ kind: 'jar' }, from, 400)).toBeNull()
    expect(folk.wouldTake(IRON, from, 1)).toBeNull()
    expect(visit(IRON, { lean: -0.7 }).folk.wouldTake(IRON, from, 400)?.near).toBeGreaterThan(HAND.reach)
    expect(visit(IRON, { book: bookOf('smith', roomFor(home.huts.length)) }).folk.wouldTake(IRON, from, 400)).toBeNull()
  })
})

describe('he goes to work before one looks away', () => {
  test('the smith strikes, and a neighbour has a bright blade by it', () => {
    const { folk, give, go, place } = visit(null)
    const who = give(IRON)
    expect(go(12, () => who.does === 'strike')).toBeLessThan(6)
    expect(place.crafts.anvils.size).toBe(1)
    expect(go(12, () => folk.all.some((k) => k !== who && k.bright))).toBeLessThan(10)
  })

  test('the carrier waters, and the field turns green under him', () => {
    const { ground, give, go } = visit(null)
    const were = ground.tones.slice()
    const who = give(WATER)
    expect(go(20, () => who.does === 'pour')).toBeLessThan(12)
    go(4)
    const { col, row } = who
    const now = ground.tones.reduce((n, tone, o) => n + (tone !== were[o] && apart({ col: o % ground.w, row: Math.floor(o / ground.w) }, { col, row }) < 40 ? 1 : 0), 0)
    expect(now).toBeGreaterThan(40)
  })

  test('the gardener plants, and it grows while one looks', () => {
    const book = bookOf('carrier', 1)
    const { give, go, place } = visit(null, { book })
    const who = give(GREEN)
    go(1)
    expect(who.role).toBe('gardener')
    expect(go(15, () => place.crafts.plants.length > 0)).toBeLessThan(8)
    go(8)
    expect(place.crafts.plants.length).toBeGreaterThan(2)
    expect(place.crafts.plants[0].since).toBeGreaterThan(2)
  })

  test('he plants a step aside from the pilot, not at his feet', () => {
    for (const row of [0, 14, 22, 30]) {
      const { give, go, place, guests } = visit(null, { book: bookOf('carrier', 1) })
      const who = give(GREEN)
      const him = { col: who.col, row: who.row + row }
      guests.pilot = him
      expect(go(20, () => place.crafts.plants.length > 3)).toBeLessThan(20)
      expect(Math.min(...place.crafts.plants.map((k) => apart(k, him)))).toBeGreaterThan(9)
    }
  })
})

test('one who was watching the ship is at work a few seconds later all the same, where no house hides him', () => {
  for (const item of [IRON, WATER]) {
    const { give, go, home, folk, place } = visit(null)
    for (const k of folk.all) {
      k.heed = 30
    }
    const who = give(item)
    expect(go(8, () => who.does === 'strike' || who.does === 'pour')).toBeLessThan(5)
    const at = place.crafts.anvils.get(who.id) ?? who
    expect(item !== IRON || home.huts.every((k) => ![0, 14].some((d) => inHut(k, { col: at.col, row: at.row + d * FORE }, 3)))).toBe(true)
  }
})

test('his water runs round what stands there and leaves it its own colour', () => {
  const { ground, home } = visit(null)
  const stone = home.stone
  if (stone === null) {
    throw new Error('no stone')
  }
  const standing = [...ground.top.keys()].filter((o) => ground.cell[o] !== o && apart({ col: ground.cell[o] % ground.w, row: Math.floor(ground.cell[o] / ground.w) }, stone) < STONE.half)
  const were = standing.map((o) => ground.tones[o])
  greened(ground, home, { at: stone, plot: null }, 0, 40)
  expect(standing.length).toBeGreaterThan(50)
  expect(standing.map((o) => ground.tones[o])).toEqual(were)
})

test('one who is knocked over lies there, gets up and goes on with his work', () => {
  for (const [item, role] of [[IRON, 'smith'], [WATER, 'carrier'], [GREEN, 'gardener']] as const) {
    const book = new Giftbook()
    const { give, go, guests, folk, ground } = visit(null, { book })
    if (role === 'gardener') {
      give(GREEN)
      go(30)
    }
    const who = give(item)
    guests.pilot = null
    go(60, () => who.does === 'strike' || who.does === 'pour' || who.does === 'plant')
    const { does, since } = who
    const here = new Here()
    here.ground = ground
    const answers = new FolkAnswers(here, folk, () => undefined)
    who.hurt = hurtBy(undefined, { force: 'push', strength: 1, reach: 20, by: 'world', at: who, dir: { x: 1, y: 0 } }, DT)
    const lies = { col: who.col, row: who.row }
    const rest = (s: number): void => void go(s, () => { answers.rest(DT); return false })
    rest(2)
    expect([who.fallen > 0, who.does, who.since, apart(who, lies) < 2]).toEqual([true, does, since, true])
    rest(2)
    expect(who.fallen).toBe(0)
    expect(who.role).toBe(role)
    expect(go(40, () => who.does === does && who.since > 0.3)).toBeLessThan(30)
  }
})

test('one sees what each of them is, in every way he stands', () => {
  const { folk, home } = visit(null)
  const here = new Here()
  here.ground = bake()
  const who = folk.all.find((k) => !k.looks.child && !k.looks.hat) as Person
  const p = new Screen()
  const drawn = (role: Role | null, face: Person['face']): Set<string> => {
    Object.assign(who, { role, face, hidden: false, col: home.hearth.col + 20, row: home.hearth.row + 30, does: 'stand', load: null })
    p.size(80, 80, false)
    p.px.fill(0)
    Object.assign(here.view, { cx: who.col, cy: who.row, sx: 40, sy: 50, z: 1 })
    paintPerson(p, who, here, 0)
    const seen = new Set<string>()
    for (let o = 0; o < p.px.length; o += 4) {
      seen.add(p.px.slice(o, o + 3).join())
    }
    return seen
  }
  for (const face of ['front', 'side'] as const) {
    const marks: [Role, string][] = [['smith', LEATHER[0].join()], ['carrier', PAIL[0].join()], ['gardener', STRAWS[0].join()]]
    const plain = drawn(null, face)
    for (const [role, mark] of marks) {
      expect(plain.has(mark)).toBe(false)
      expect(drawn(role, face).has(mark)).toBe(true)
      expect(drawn(role, face).has(who.looks.dye.c.map(Math.round).join())).toBe(true)
    }
  }
  expect(HAND.flies).toBeLessThan(0.5)
})
