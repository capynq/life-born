import { afterAll, describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { CivFirsts } from '../src/app/civFirsts'
import { CivNods, nodAt } from '../src/app/civNods'
import { BOLD_LEAN, NOD_DECK, NOD_HUE, type NodClass } from '../src/app/civNods.constants'
import { CivShields } from '../src/app/civShields'
import { homeKindAt } from '../src/app/homeKind'
import { yearOfStep } from '../src/engine/civClock'
import type { SimEvent } from '../src/engine/events'
import { CIV_EPITAPH_COLUMNS, CIV_FLAG, CIV_ROW_COLUMNS } from '../src/features/civs'
import { epitaphsOf, rowsOf } from '../src/features/civs/frame'
import { civName, civTitle, civWord, giveCivNames } from '../src/names/civNames'
import { HEADS, isBlocked, MIDS } from '../src/names/generate'
import { HueBook, type People as HuePeople } from '../src/render/civHues'
import { CIV_HUES } from '../src/render/civInk'
import { hash32 } from '../src/sim/rng'
import { STAGE } from '../src/systems/civ/config'
import { traitsOf } from '../src/systems/civ/draws'
import { advance } from '../src/systems/civ/loop'
import type { CivWorld } from '../src/systems/civ/types'
import { createWorld } from '../src/systems/civ/world'
import { specFor } from '../src/systems/specMemo'
import { CivTab, type CivTabView } from '../src/ui/civTab'
import { ChargeBook } from '../src/ui/shieldCharge'
import type { HomeKind } from '../src/ui/shieldCharges.constants'
import { NOD_TEXT, type NodKey } from '../src/ui/nodText'
import { allocateFrame } from '../src/worker/frameData'
import { withStubDom, type StubElement } from './helpers/stubDom'
import { foundingPlan, galaxyGraph, queuePlan, STEPS_PER_MIN } from './helpers/civGraph'

type Tables = { civRows: Float64Array; civEpitaphs: Float64Array }
interface People { id: number; parent: number; homeSys: number; slot: number; ice: boolean; born: number; ended?: boolean }

const KEYS = Object.keys(NOD_TEXT) as NodKey[]
const CLASS_OF_NOD = new Map((Object.keys(NOD_DECK) as NodClass[]).flatMap((cls) => NOD_DECK[cls].nods.map((nod) => [nod, cls] as const)))
const nodsIn = (seed: number, tables: Tables, count: number): (NodKey | null)[] => {
  const nods = new CivNods(seed, () => tables)
  return Array.from({ length: count }, (_, civ) => nods.nodOf(civ))
}
const found = (nods: readonly (NodKey | null)[]): NodKey[] => nods.filter((nod) => nod !== null)

function tablesOf(peoples: readonly People[]): Tables {
  const live = peoples.filter((p) => p.ended !== true)
  const gone = peoples.filter((p) => p.ended === true)
  const civRows = new Float64Array(live.length * CIV_ROW_COLUMNS)
  live.forEach((p, k) => {
    const o = k * CIV_ROW_COLUMNS
    civRows[o] = p.id
    civRows[o + 1] = p.parent
    civRows[o + 3] = p.slot
    civRows[o + 8] = p.born
    civRows[o + 12] = p.ice ? CIV_FLAG.ice : 0
    civRows[o + 25] = p.homeSys
  })
  const civEpitaphs = new Float64Array(gone.length * CIV_EPITAPH_COLUMNS)
  gone.forEach((p, k) => civEpitaphs.set([p.id, p.homeSys, p.born, p.born + 1, 0, 1, p.parent, p.slot, p.ice ? 1 : 0, 0, -1, 0, -1], k * CIV_EPITAPH_COLUMNS))
  return { civRows, civEpitaphs }
}

/* Peoples in the shares two real universes showed (land 25, sea 28, under ice 33, desert 9, broke away 68 of 163), on worlds this seed really has; one in eighteen rises where an earlier one did. */
function peoplesOf(seed: number, count: number): People[] {
  const homes = new Map<HomeKind, { sys: number; slot: number }[]>([['land', []], ['sea', []], ['desert', []]])
  for (let sys = 1; sys < 700; sys++) {
    for (const planet of specFor(seed, sys).planets) {
      homes.get(homeKindAt(seed, sys, planet.index, false))?.push({ sys, slot: planet.index })
    }
  }
  const out: People[] = []
  for (let id = 0; id < count; id++) {
    const roll = hash32(seed, id) % 163
    const born = 1_000_000 + 977 * id
    if (id > 0 && roll < 68) {
      out.push({ id, parent: hash32(id, seed) % id, homeSys: 5, slot: -1, ice: false, born })
      continue
    }
    const kind: HomeKind = roll < 77 ? 'desert' : roll < 105 ? 'sea' : roll < 130 ? 'land' : 'ice'
    const earlier = out.filter((p) => p.parent < 0)
    if (roll % 18 === 0 && earlier.length > 0) {
      const same = earlier[hash32(id, 7) % earlier.length]
      out.push({ ...same, id, born })
      continue
    }
    const list = homes.get(kind === 'ice' ? 'sea' : kind)!
    const home = list[hash32(hash32(seed, 11), id) % list.length]
    out.push({ id, parent: -1, homeSys: home.sys, slot: home.slot, ice: kind === 'ice', born })
  }
  return out
}

describe('the words', () => {
  test('every name and every spare is short, its own, clean and never one an ordinary people gets', () => {
    const tails = ['ni', 'ri', 'li', 'shi', 'ran', 'lan', 'dar', 'tei', 'vi', 'sai', 'mor', 'kan', 'thi', 'ren', 'lo', 'zu']
    const ordinary = new Set(HEADS.flatMap((head) => MIDS.flatMap((mid) => tails.map((tail) => head + mid + tail))))
    expect(ordinary.has(civName(3, 1))).toBe(true)
    const names = KEYS.flatMap((nod) => [NOD_TEXT[nod].name, NOD_TEXT[nod].spare])
    expect(new Set(names).size).toBe(names.length)
    expect(names.filter((name) => !/^[A-Z][a-z]{4,9}$/.test(name) || isBlocked(name) || ordinary.has(name))).toEqual([])
    expect(KEYS.filter((nod) => NOD_TEXT[nod].line.length > 48 || NOD_TEXT[nod].line.split(' ').length > 8)).toEqual([])
  })

  test('every nod is in one deck and has a hue of the map', () => {
    expect([...CLASS_OF_NOD.keys()].sort()).toEqual([...KEYS].sort())
    expect((Object.keys(NOD_DECK) as NodClass[]).flatMap((cls) => NOD_DECK[cls].nods).length).toBe(KEYS.length)
    expect(KEYS.every((nod) => NOD_HUE[nod] >= 0 && NOD_HUE[nod] < CIV_HUES)).toBe(true)
  })
})

describe('who is a nod', () => {
  test('a class hands each of its nods out once, one in each run of its gap, and no more after that', () => {
    for (const cls of Object.keys(NOD_DECK) as NodClass[]) {
      const { gap, nods } = NOD_DECK[cls]
      for (let seed = 0; seed < 40; seed++) {
        const dealt = Array.from({ length: gap * (nods.length + 3) }, (_, rank) => nodAt(seed, cls, rank))
        const turns = dealt.flatMap((nod, rank) => (nod === null ? [] : [Math.floor(rank / gap)]))
        expect(turns).toEqual(nods.map((_, turn) => turn))
        expect(found(dealt).sort()).toEqual([...nods].sort())
      }
    }
  })

  test('nods are rare, never twice in a universe, and how each began fits what it nods to', () => {
    let early = 0
    let late = 0
    const seen = new Set<NodKey>()
    const SEEDS = 60
    for (let seed = 1; seed <= SEEDS; seed++) {
      const peoples = peoplesOf(seed, 160)
      const nods = nodsIn(seed, tablesOf(peoples), peoples.length)
      const got = found(nods)
      expect(new Set(got).size).toBe(got.length)
      early += found(nods.slice(0, 50)).length
      late += got.length
      nods.forEach((nod, id) => {
        if (nod === null) {
          return
        }
        seen.add(nod)
        const p = peoples[id]
        const { drive, caution } = traitsOf(seed, id, p.born)
        const cls = CLASS_OF_NOD.get(nod)!
        const second = p.parent < 0 && peoples.some((q) => q.id < id && q.parent < 0 && q.homeSys === p.homeSys && q.slot === p.slot)
        const bold = drive - caution > BOLD_LEAN
        const home = homeKindAt(seed, p.homeSys, p.slot, p.ice)
        const cap = (kind: string): string => `${kind}${bold ? 'Bold' : 'Rest'}`
        const expected = p.parent >= 0 ? cap('broke') : second ? 'second' : home === 'desert' || home === 'ice' ? cap(home) : bold ? 'bold' : home
        expect(`${nod} ${cls}`).toBe(`${nod} ${expected}`)
      })
    }
    expect(early / SEEDS).toBeGreaterThan(1)
    expect(early / SEEDS).toBeLessThan(3)
    expect(late / SEEDS).toBeGreaterThan(4)
    expect(late / SEEDS).toBeLessThan(8)
    expect(seen.size).toBe(KEYS.length)
  })

  test('a people keeps its answer as later peoples appear, once it has ended, and on a page opened later', () => {
    let kept = 0
    for (let seed = 1; seed <= 12; seed++) {
      const peoples = peoplesOf(seed, 160)
      let tables = tablesOf(peoples.slice(0, 1))
      const page = new CivNods(seed, () => tables)
      const first = peoples.map((_, id) => {
        tables = tablesOf(peoples.slice(0, id + 1).map((p) => ({ ...p, ended: p.id < id - 20 })))
        return page.nodOf(id)
      })
      expect([...page.missed]).toEqual([])
      expect(peoples.map((p) => page.nodOf(p.id))).toEqual(first)
      expect(nodsIn(seed, tables, 160)).toEqual(first)
      expect(nodsIn(seed, tablesOf(peoples.map((p) => ({ ...p, ended: true }))), 160)).toEqual(first)
      expect(page.all()).toEqual(first.flatMap((nod, civ) => (nod === null ? [] : [{ civ, nod }])))
      kept += found(first).length
    }
    expect(kept).toBeGreaterThan(20)
  })

  test('a people asked for before any frame shows it stays an ordinary people, so its name never changes', () => {
    const seed = 1
    const peoples = peoplesOf(seed, 160)
    const all = tablesOf(peoples)
    const nodId = nodsIn(seed, all, 160).findIndex((nod) => nod !== null)
    let tables: Tables | null = null
    const page = new CivNods(seed, () => tables)
    expect(page.nodOf(nodId)).toBeNull()
    expect(page.nodOf(-1)).toBeNull()
    tables = all
    expect(page.nodOf(nodId)).toBeNull()
    expect([...page.missed]).toEqual([nodId])
    const others = peoples.map((p) => p.id).filter((id) => id !== nodId)
    expect(others.map((id) => page.nodOf(id))).toEqual(others.map((id) => nodsIn(seed, all, 160)[id]))
  })
})

describe('the model and the page', () => {
  const runs = new Map<number, { w: CivWorld; pages: Tables[] }>()
  const run = (seed: number): { w: CivWorld; pages: Tables[] } => {
    const known = runs.get(seed)
    if (known !== undefined) {
      return known
    }
    const graph = galaxyGraph(seed + 2, 500, 90)
    const w = createWorld(seed, graph, 33 * STEPS_PER_MIN - 5)
    queuePlan(w, foundingPlan(seed, graph, 90, 33, 90), yearOfStep)
    const host = new Int32Array(graph.n).fill(-1)
    const pages: Tables[] = []
    for (const minute of [45, 60, 90, 150]) {
      advance(w, yearOfStep(minute * STEPS_PER_MIN))
      pages.push({ civRows: rowsOf({ host } as unknown as Parameters<typeof rowsOf>[0], w), civEpitaphs: epitaphsOf(w) })
    }
    const out = { w, pages }
    runs.set(seed, out)
    return out
  }

  test('the boldness the page works out is the one the sim drew, for every people', () => {
    let checked = 0
    for (const seed of [2, 3, 11]) {
      const { w } = run(seed)
      for (const civ of w.civs) {
        expect(traitsOf(seed, civ.id, civ.born)).toEqual({ drive: civ.drive, caution: civ.caution })
        checked++
      }
    }
    expect(checked).toBeGreaterThan(250)
  }, 120_000)

  test('a page opened at any age gives every people the same answer, living or ended', () => {
    let some = 0
    for (const seed of [2, 3, 11, 12]) {
      const { w, pages } = run(seed)
      const last = nodsIn(seed, pages[pages.length - 1], w.civs.length)
      for (const tables of pages) {
        const count = tables.civRows.length / CIV_ROW_COLUMNS + tables.civEpitaphs.length / CIV_EPITAPH_COLUMNS
        expect(nodsIn(seed, tables, count)).toEqual(last.slice(0, count))
      }
      expect(w.civs.some((civ) => civ.stage === STAGE.ended)).toBe(true)
      some += found(last).length
    }
    expect(some).toBeGreaterThan(3)
  }, 120_000)
})

describe('where a nod shows', () => {
  const SEED = 91_001
  const peoples = peoplesOf(SEED, 160)
  const tables = tablesOf(peoples)
  const nods = new CivNods(SEED, () => tables)
  const nodOf = (civ: number): NodKey | null => nods.nodOf(civ)
  afterAll(() => giveCivNames(SEED, () => null))

  test('one switch gives a nod its name in every form, and the others keep theirs', () => {
    const plain = peoples.map((p) => civName(SEED, p.id))
    const elsewhere = peoples.map((p) => civName(SEED + 1, p.id))
    giveCivNames(SEED, (civ) => {
      const nod = nodOf(civ)
      return nod === null ? null : NOD_TEXT[nod].name
    })
    for (const { id } of peoples) {
      const nod = nodOf(id)
      const name = nod === null ? plain[id] : NOD_TEXT[nod].name
      expect([civName(SEED, id), civTitle(SEED, id), civWord(SEED, id)]).toEqual([name, `The ${name}`, `the ${name}`])
    }
    expect(peoples.map((p) => civName(SEED + 1, p.id))).toEqual(elsewhere)
  })

  test('a frame object used again with new tables is read again, as without a worker', () => {
    const { civ, nod } = nods.all()[0]
    const frame = tablesOf(peoples.slice(0, civ))
    const page = new CivNods(SEED, () => frame)
    expect(page.all()).toEqual([])
    Object.assign(frame, tablesOf(peoples.slice(0, civ + 1)))
    expect(page.nodOf(civ)).toBe(nod)
    expect(page.missed.size).toBe(0)
  })

  test('the news of a frame names a nod founded in that very frame, before the civ book has read it', () => {
    const { civ, nod } = nods.all()[0]
    let latest: Tables = tablesOf(peoples.slice(0, civ))
    const page = new CivNods(SEED, () => latest)
    giveCivNames(SEED, (id) => {
      const key = page.nodOf(id)
      return key === null ? null : NOD_TEXT[key].name
    })
    expect(page.all()).toEqual([])
    const told: string[] = []
    const firsts = new CivFirsts({ seed: SEED, book: new CivBook(), log: { hasPinned: () => false, push: (draft) => told.push(draft.text) }, toasts: { push: () => {} }, galaxies: () => [], whereOf: () => null })
    const frame = allocateFrame(4)
    firsts.observe(frame, 0)
    latest = tablesOf(peoples.slice(0, civ + 1))
    firsts.noteEvent({ type: 'civStage', civ, year: 5, stage: STAGE.starfaring } as SimEvent, frame)
    expect(told.length).toBe(1)
    expect(told[0]).toContain(`the ${NOD_TEXT[nod].name}`)
    expect(page.missed.size).toBe(0)
  })

  test('its line stands in the panel behind the more key, and the row is gone for every other people', () => {
    withStubDom(() => {
      const tab = new CivTab({ owns: () => false } as unknown as ConstructorParameters<typeof CivTab>[0], { pickCiv: () => {} })
      const line = (tab.more as unknown as StubElement).find((n) => n.className.includes('card-civ-motto'))[0]
      const view: CivTabView = { civ: 1, name: 'The Dolfinks', hue: '#fff', emblem: '', crest: '', ended: false, stage: { icon: '', text: '', tip: '' }, badge: null, ladder: [], holds: [], history: null, meters: [], lines: [], turns: [], relations: [] }
      tab.show({ ...view, motto: NOD_TEXT.dolphin.line })
      expect([line.hidden, line.textContent]).toEqual([false, NOD_TEXT.dolphin.line])
      tab.show({ ...view, civ: 2 })
      expect(line.hidden).toBe(true)
    })
  })

  test('a nod bears its own charge, and every other people the shield it bore before, home star in sight or not', () => {
    const frame = { ...allocateFrame(4), count: 0, ...tables }
    const book = new CivBook()
    book.read(frame)
    expect(book.homeSysOf(book.civs.get(0)!)).toBe(-1)
    const shields = new CivShields({ seed: SEED, book, hues: { hueOf: () => 1, patternOf: () => 0 }, nodOf })
    const charges = new ChargeBook(SEED)
    for (const p of peoples) {
      const kind = p.parent >= 0 ? null : homeKindAt(SEED, p.homeSys, p.slot, p.ice)
      const look = shields.lookOf(p.id, false)
      expect([look.home, look.brokeAway, look.charge]).toEqual([kind ?? 'land', kind === null, nodOf(p.id) ?? charges.of(p.id, kind)])
    }
  })

  test('a nod takes the hue it would like while no mate wears it and it is not its parent\'s', () => {
    const mates = (parent = -1): HuePeople[] => [0, 1, 2].map((civ) => ({ parent: civ === 2 ? parent : -1, born: civ, birthGalaxy: 1 }))
    const dealt = (likes: number, parent = -1): HueBook => {
      const hues = new HueBook()
      hues.wishOf = (civ) => (civ === 2 ? likes : -1)
      const list = mates(parent)
      hues.deal(2, (civ) => list[civ])
      return hues
    }
    const plain = dealt(-1)
    const wish = Array.from({ length: CIV_HUES }, (_, hue) => hue).find((hue) => [0, 1, 2].every((civ) => hue !== plain.hueOf(civ)))!
    expect(dealt(wish).hueOf(2)).toBe(wish)
    const taken = dealt(plain.hueOf(0))
    expect([0, 1].map((civ) => taken.hueOf(civ))).toEqual([plain.hueOf(0), plain.hueOf(1)])
    expect(taken.hueOf(2)).not.toBe(plain.hueOf(0))
    const child = new HueBook()
    const list: HuePeople[] = [{ parent: -1, born: 0, birthGalaxy: 1 }, { parent: 0, born: 1, birthGalaxy: 2 }]
    child.wishOf = (civ) => (civ === 1 ? child.hueOf(0) : -1)
    child.deal(1, (civ) => list[civ])
    expect(child.hueOf(1)).not.toBe(child.hueOf(0))
  })
})
