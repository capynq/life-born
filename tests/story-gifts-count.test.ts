import { describe, expect, test } from 'bun:test'
import { Needs } from '../src/story/flight/needs'
import { Finds, noFinds } from '../src/story/hands/finds'
import { GIVEN, NO_ID, type Item } from '../src/story/hands/things/load'
import { Works } from '../src/story/hands/works'
import { noYard } from '../src/story/hands/yard/yard'
import { Puffs } from '../src/story/land/craft/puffs'
import { Shuttle } from '../src/story/land/craft/shuttle'
import { Pilot } from '../src/story/land/pilot/pilot'
import { Tracks } from '../src/story/land/view/tracks'
import type { Table } from '../src/story/village/meet/giving'
import type { Person } from '../src/story/village/folk/person'
import { Giftbook } from '../src/story/village/gifts'
import { WARMTH } from '../src/story/village/meet/meet.constants'
import { roomFor } from '../src/story/village/roles/role'
import { tableOf } from './helpers/storyFolk'
import { HOME, KEY, living, pilot, SHY, thing } from './helpers/storyVillage'

const IRON: Item = { kind: 'iron', shape: 1, id: 9 }
const WATER: Item = { kind: 'water', shape: 0, id: NO_ID }
type Lives = ReturnType<typeof living>

/* He goes to that one with it, or to whoever turns to him, and holds it out. */
function hands({ folk, go }: Lives, item: Item, table: Table, to?: Person): Person {
  const by = (k: Person) => ({ col: k.col + 4, row: k.row + 3 })
  for (let n = 0; n < 800 && (folk.waits(item) === null || (to !== undefined && folk.waits(item)?.at !== to)); n++) {
    go(0.05, { pilot: to === undefined ? pilot : by(to), bears: item, aims: to ?? null, table })
  }
  const who = folk.waits(item)?.at as Person
  expect(folk.take(item, by(who), { x: who.col, y: who.row })).toBe(true)
  return who
}

const thanksIn = (given: readonly Item[]): number => given.filter((k) => k.id === GIVEN).length
const freshIn = (book: Giftbook): number => book.state.fresh?.[KEY]?.length ?? 0

/* A shy village one place short of all the smiths it has room for, and one of it on his way to iron that lies there. */
function almostFull() {
  const { folk: some } = living(new Giftbook())
  const smiths = some.all.filter((k) => !k.looks.child).slice(0, roomFor(HOME.hamlets[0].huts.length) - 1)
  const book = new Giftbook({ [KEY]: Object.fromEntries(smiths.map((k) => [k.id, 'smith' as const])) })
  const lives = living(book, { ...SHY, lean: -0.25 })
  const laid = [thing('iron', 200)]
  const { table } = tableOf(laid)
  const walker = (): Person | undefined => lives.folk.all.find((k) => k.called && k.stop?.does === 'lay')
  lives.go(60, { table }, () => walker() !== undefined)
  const taker = walker() as Person
  const other = lives.folk.all.find((k) => k !== taker && !k.looks.child && !k.hidden && k.role === null) as Person
  return { book, lives, laid, table, taker, other }
}

describe('nothing is taken before its place is sure:', () => {
  test('what lies there stays when the last place was filled while one was on his way to it', () => {
    const { book, lives, laid, table, taker, other } = almostFull()
    hands(lives, IRON, table, other)
    expect(taker.stop?.does).toBe('lay')
    lives.go(60, { table }, () => !taker.called)
    lives.go(20, { table })
    expect([laid.length, freshIn(book)]).toEqual([1, 1])
  })

  test('and when he reaches it while the last one is still in the air', () => {
    const { book, lives, laid, table, taker, other } = almostFull()
    hands(lives, IRON, table, other)
    taker.stop?.then?.()
    lives.go(20, { table })
    expect([laid.length, freshIn(book), other.role]).toEqual([1, 1, 'smith'])
  })
})

describe('thanks', () => {
  /* Someone has his iron, and one of them comes out of a house with something for him. */
  function thanked() {
    const book = new Giftbook()
    const lives = living(book)
    const { table, given } = tableOf()
    const smith = hands(lives, IRON, table)
    const bringer = (): Person | undefined => lives.folk.all.find((k) => k.bears?.id === GIVEN)
    return { book, lives, table, given, smith, bringer }
  }

  test('and what he asks for come though a thing one of them once looked at is gone, now that the village has warmed', () => {
    const book = new Giftbook()
    const lives = living(book, { ...SHY, lean: -0.25 })
    const laid = [thing('iron', 200)]
    const { table, given } = tableOf(laid)
    lives.go(0.3, { table })
    const { memory } = lives.folk.places[0]
    memory.trust = WARMTH.gift
    const carrier = hands(lives, WATER, table)
    laid.length = 0
    lives.go(120, { pilot, table })
    expect([freshIn(book), thanksIn(given)]).toEqual([1, 1])
    memory.trust = 0
    memory.calm = 0
    laid.push(thing('iron', 200))
    lives.go(0.3, { table })
    memory.trust = 1
    lives.folk.ask(carrier)
    laid.length = 0
    lives.go(60, { pilot, table })
    expect([freshIn(book), given.at(-1)?.kind]).toEqual([0, 'water'])
  })

  test('are not lost when the one who brings them is given something himself', () => {
    const { lives, table, given, bringer } = thanked()
    lives.go(30, { pilot, table }, () => bringer()?.role === null)
    const who = bringer() as Person
    hands(lives, WATER, table, who)
    lives.go(180, { pilot, table })
    expect([who.role, thanksIn(given)]).toEqual(['carrier', 2])
  })

  test('are not lost when he asks for his gift meanwhile', () => {
    const { book, lives, table, given, smith, bringer } = thanked()
    lives.go(30, { pilot, table }, () => bringer() !== undefined)
    lives.folk.ask(smith)
    lives.go(180, { pilot, table })
    expect(given.map((k) => k.kind).sort()).toEqual(['iron', 'sheaf'])
    expect(freshIn(book)).toBe(0)
  })

  test('come once for one thing, however often he asks for it and gives it again, on a new page too', () => {
    const { book, lives, table, given, smith } = thanked()
    lives.go(120, { pilot, table })
    expect(thanksIn(given)).toBe(1)
    lives.folk.ask(smith)
    lives.go(60, { pilot, table })
    hands(lives, { ...IRON, id: NO_ID }, table)
    lives.go(120, { pilot, table })
    expect([freshIn(book), thanksIn(given)]).toEqual([1, 1])
    const { gifts } = new Finds(structuredClone(new Finds({ ...noFinds(null), ...book.state }).state))
    const later = living(gifts)
    const more = tableOf()
    later.go(60, { pilot, table: more.table })
    expect(more.given).toHaveLength(0)
    hands(later, WATER, more.table)
    later.go(120, { pilot, table: more.table })
    expect(thanksIn(more.given)).toBe(1)
  })
})

test('a plate in the air is his until it has come to them, and is counted once', () => {
  const book = new Giftbook()
  const lives = living(book)
  const { folk, here } = lives
  const { table } = tableOf()
  const him = new Pilot()
  const { hands: his } = new Works({ here, ship: new Shuttle(), puffs: new Puffs(), tracks: new Tracks(), needs: new Needs(), finds: new Finds(noFinds(null)), pilot: him, yard: noYard(), water: () => null, sow: () => undefined, worldOf: () => null, folk })
  const count = (): [number, number] => [his.plates.length, freshIn(book)]
  his.held.raise(IRON, 0, 0)
  lives.go(20, { pilot, bears: IRON, table }, () => folk.waits(IRON) !== null)
  const { col, row } = folk.waits(IRON)?.at ?? pilot
  Object.assign(him, { col, row })
  his.hand()
  expect(his.held.item).toBeNull()
  expect(count()).toEqual([1, 0])
  lives.go(1, { pilot, table })
  expect(count()).toEqual([0, 1])
})
