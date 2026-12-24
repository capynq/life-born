import { describe, expect, test } from 'bun:test'
import type { CivInfo, Epitaph } from '../src/app/civBook'
import { GuardScene, type WatchedLog } from '../src/app/guardScene'
import { lastSpaceWar } from '../src/app/scarBook'
import type { WarRow } from '../src/app/warPosts'
import { WORLD_ROW_UNDER } from '../src/features/worlds/frame'
import { EASE_S, TAKER_SHIPS, TAKER_YEARS, TOLD_KEPT } from '../src/render/guard/guard.constants'
import type { GuardSite } from '../src/render/guard/guardRule'
import { presence } from '../src/render/guard/guardSize'
import { END, LIGHT_FLAG, STAGE } from '../src/systems/civ/config'
import { PATTERN } from '../src/systems/civ/patterns'
import { LOG, WORLD } from '../src/systems/world/config'

/* Warships and wrecks (LB-143, step 7) from the sim's tables: only where a war is or was. */

const YEAR = 1e10
type Book = Parameters<GuardScene['read']>[0]
interface Star {
  sys: number
  civ: number
  slot?: number
  rebel?: boolean
  links?: number[]
}
const person = (p: Partial<CivInfo>): CivInfo => ({ id: 1, parent: -1, stage: STAGE.starfaring, stageYear: YEAR - 1e6, seatHost: 110, seatSlot: 2, homeSys: 10, pattern: -1, lights: 6, lostConflict: 0, ...p }) as CivInfo
const dead = (p: Partial<Epitaph>): Epitaph => ({ id: 7, homeSys: 10, slot: 2, stars: true, peak: 4, ended: YEAR - 10, cause: END.other, joined: -1, ...p }) as Epitaph
const row = (p: Partial<WarRow>): WarRow => ({ civ: 1, sysId: 10, slot: 2, stage: STAGE.spacefaring, wars: 1, bits: 0, ended: -1, ...p })

let rev = 0
const bookOf = (civs: CivInfo[], stars: Star[] = [], worldYear = YEAR, epitaphs: Epitaph[] = []): Book =>
  ({
    civs: new Map(civs.map((c) => [c.id, c])),
    epitaphs: new Map(epitaphs.map((e) => [e.id, e])),
    rev: ++rev,
    worldYear,
    count: stars.length,
    sys: stars.map((s) => s.sys),
    civ: stars.map((s) => s.civ),
    colony: stars.map((s) => s.slot ?? 1),
    flags: stars.map((s) => (s.rebel === true ? LIGHT_FLAG.faction : 0)),
    linkOf: (r: number, k: number) => stars[r].links?.[k] ?? -1,
    isMark: () => false,
    sysOfHost: (host: number) => (host < 0 ? -1 : host - 100),
  }) as unknown as Book

const hues = { hueOf: (civ: number) => civ % 8, changes: 0 }
const seen = (scene: GuardScene, book: Book, rows: WarRow[] = [], clock = 0, watched: WatchedLog | null = null, still = false): ReadonlyMap<number, GuardSite[]> => {
  scene.read(book, rows)
  scene.sync(book, hues, watched, clock, still)
  return scene.sites
}
const fleet = (s: GuardSite | undefined, foe: boolean): number => (s?.ships ?? []).filter((q) => q.foe === foe).length
const SPLIT: Star[] = [{ sys: 10, civ: 1, slot: 2, links: [11] }, { sys: 11, civ: 1, links: [10, 12] }, { sys: 12, civ: 1, rebel: true, links: [11, 13] }, { sys: 13, civ: 1, rebel: true, links: [12] }]

describe('where a war is on', () => {
  test('none in peace, and none for a home without ships', () => {
    expect(seen(new GuardScene(), bookOf([person({})], SPLIT), [row({ wars: 0 })]).size).toBe(0)
    expect(seen(new GuardScene(), bookOf([person({ stage: STAGE.worldwide })]), [row({ stage: STAGE.worldwide })]).size).toBe(0)
    expect(seen(new GuardScene(), bookOf([person({})]), [row({ bits: WORLD_ROW_UNDER })]).size).toBe(0)
    expect(seen(new GuardScene(), bookOf([person({})]), [row({ ended: YEAR })]).size).toBe(0)
  })

  test('a civil war: a guard at the seat, both sides only at stars joined across', () => {
    const sites = seen(new GuardScene(), bookOf([person({ pattern: PATTERN.civilWar })], SPLIT))
    expect([...sites.keys()].sort()).toEqual([10, 11, 12])
    expect([fleet(sites.get(10)![0], false), fleet(sites.get(10)![0], true)]).toEqual([2, 0])
    expect([fleet(sites.get(11)![0], false), fleet(sites.get(11)![0], true)]).toEqual([2, 1])
    const sides = (sys: number): number[] => sites.get(sys)![0].ships.filter((s) => s.foe).map((s) => s.side)
    expect([sides(11), sides(12)]).toEqual([[1], [0]])
    expect(sites.get(11)![0].wrecks).toHaveLength(0)
  })

  test('a home world at war in its space age: both sides over that world', () => {
    const [home] = seen(new GuardScene(), bookOf([person({ stage: STAGE.spacefaring })]), [row({})]).get(10)!
    expect([home.slot, fleet(home, false), fleet(home, true)]).toEqual([2, 2, 2])
  })
})

describe('what is left of it', () => {
  test('wrecks of both sides when a civil war ends, and ships that leave', () => {
    const scene = new GuardScene()
    seen(scene, bookOf([person({ pattern: PATTERN.civilWar })], SPLIT))
    const after = bookOf([person({})], SPLIT, YEAR + 5)
    expect(seen(scene, after, [], 100).get(11)![0].wrecks.map((w) => [w.foe, w.year])).toEqual([[false, YEAR + 5], [true, YEAR + 5]])
    expect(scene.sites.get(11)![0].ships.every((s) => s.left === 100)).toBe(true)
    scene.sync(after, hues, null, 100 + EASE_S, false)
    expect(scene.sites.get(11)![0].ships).toHaveLength(0)
    expect(seen(scene, bookOf([person({})], SPLIT, YEAR + 5 + WORLD.ruinFadeYears), [], 200).size).toBe(0)
  })

  test('no wrecks where the front only moved on', () => {
    const scene = new GuardScene()
    const war = person({ pattern: PATTERN.civilWar })
    seen(scene, bookOf([war], SPLIT))
    const moved = SPLIT.map((s) => (s.sys === 11 ? { ...s, links: [10] } : s.sys === 12 ? { ...s, links: [13] } : s))
    const sites = seen(scene, bookOf([war], moved, YEAR + 1), [], 50)
    expect([...sites.values()].flat().every((s) => s.wrecks.length === 0)).toBe(true)
  })

  test('a star taken by another people: its guard for a time, and the loser\'s wrecks', () => {
    const scene = new GuardScene()
    const both = [person({ lostConflict: 1 }), person({ id: 2, seatHost: 120 })]
    seen(scene, bookOf([person({}), both[1]], [{ sys: 11, civ: 1 }]))
    const [site] = seen(scene, bookOf(both, [{ sys: 11, civ: 2 }], YEAR + 1), [], 9).get(11)!
    expect(site.ships.map((s) => [s.civ, s.foe, s.came])).toEqual(Array.from({ length: TAKER_SHIPS }, () => [2, false, 9]))
    expect(site.wrecks.map((w) => w.civ)).toEqual([1])
    seen(scene, bookOf(both, [{ sys: 11, civ: 2 }], YEAR + 1 + TAKER_YEARS), [], 20)
    scene.sync(bookOf(both, [{ sys: 11, civ: 2 }], YEAR + 1 + TAKER_YEARS), hues, null, 30, false)
    expect([scene.sites.get(11)![0].ships.length, scene.sites.get(11)![0].wrecks.length]).toEqual([0, 1])
  })

  test('no fight for a star let go and claimed by others between two reads: only as many as the loser lost by force', () => {
    const at = (civ: number, more: number, lost: number): Book => bookOf([person({ lostConflict: lost }), person({ id: 2, seatHost: 120 })], [11, 12, 13].map((sys) => ({ sys, civ })), YEAR + more)
    for (const [before, after, fights] of [[0, 0, 0], [4, 4, 0], [4, 5, 1], [0, 3, 3]]) {
      const scene = new GuardScene()
      seen(scene, at(1, 0, before))
      expect(seen(scene, at(2, 1, after)).size).toBe(fights)
    }
  })

  test('no fight for stars a breakaway people takes along, or on the first look', () => {
    const scene = new GuardScene()
    seen(scene, bookOf([person({})], [{ sys: 11, civ: 1 }]))
    expect(seen(scene, bookOf([person({}), person({ id: 2, parent: 1 })], [{ sys: 11, civ: 2 }], YEAR + 1)).size).toBe(0)
    expect(seen(scene, bookOf([person({}), person({ id: 2, parent: 1 })], [{ sys: 11, civ: 1 }], YEAR + 2)).size).toBe(0)
    expect(seen(new GuardScene(), bookOf([person({}), person({ id: 2 })], [{ sys: 11, civ: 2 }])).size).toBe(0)
  })

  test('a home war\'s wrecks come back from the world\'s log after a reload', () => {
    const log = Float64Array.from([YEAR - 900, LOG.warEnded, 1, 2, 0, YEAR - 800, LOG.stage, STAGE.spacefaring, -1, -1, YEAR - 90, LOG.warEnded, 1, 2, 0])
    const watched: WatchedLog = { civ: 1, sysId: 10, slot: 2, log }
    const book = bookOf([person({})])
    expect(seen(new GuardScene(), book, [row({ wars: 0 })], 0, watched).get(10)![0].wrecks.map((w) => w.year)).toEqual([YEAR - 90, YEAR - 90])
    expect(lastSpaceWar(log.slice(0, 10), Infinity)).toBe(-1)
    expect(lastSpaceWar(log.slice(0, 5), Infinity)).toBe(-1)
    expect(lastSpaceWar(log.slice(0, 5), YEAR - 1000)).toBe(YEAR - 900)
  })

  test('a fallen people\'s only when another brought it down, not when it joined one', () => {
    const at = (e: Partial<Epitaph>): number => seen(new GuardScene(), bookOf([], [], YEAR, [dead(e)])).size
    expect(at({})).toBe(1)
    expect([END.self, END.cosmic, END.faded, END.worldLost, END.universe].map((cause) => at({ cause }))).toEqual([0, 0, 0, 0, 0])
    expect(at({ stars: false })).toBe(0)
    expect(at({ ended: YEAR - WORLD.ruinFadeYears })).toBe(0)
    expect(at({ joined: 3 })).toBe(0)
  })

  test('one that joined another has none later either, when its old star is let go and settled again', () => {
    const scene = new GuardScene()
    const other = person({ id: 3, seatHost: 130 })
    const gone = [dead({ joined: 3 })]
    expect(seen(scene, bookOf([other], [{ sys: 10, civ: 3 }], YEAR, gone)).size).toBe(0)
    expect(seen(scene, bookOf([other], [], YEAR + 5000, gone)).size).toBe(0)
    expect(seen(scene, bookOf([other], [{ sys: 10, civ: 3 }], YEAR + 9000, gone)).size).toBe(0)
  })

  test('a civil war laid down by joining another people leaves none, one that ends its people does', () => {
    for (const [joined, count] of [[3, 0], [-1, 3]]) {
      const scene = new GuardScene()
      seen(scene, bookOf([person({ pattern: PATTERN.civilWar })], SPLIT))
      const sites = seen(scene, bookOf([], [], YEAR + 5, [dead({ id: 1, ended: YEAR + 4, joined, cause: joined < 0 ? END.self : END.other })]))
      expect([...sites.values()].filter(([s]) => s.wrecks.length > 0)).toHaveLength(count)
    }
  })

  test('natives that leap take over their own star from the people that had settled it: no fight', () => {
    const settlers = person({ id: 2, seatHost: 120, homeSys: 20 })
    const natives = (stage: number): CivInfo => person({ stage })
    const beaten = { ...settlers, lostConflict: 1 }
    const held = [{ sys: 10, civ: 2 }, { sys: 20, civ: 2 }]
    const scene = new GuardScene()
    seen(scene, bookOf([settlers, natives(STAGE.spacefaring)], held))
    expect(seen(scene, bookOf([settlers, natives(STAGE.starfaring)], [{ sys: 10, civ: 1 }, held[1]], YEAR + 1), [], 9).size).toBe(0)
    expect([...seen(scene, bookOf([beaten, natives(STAGE.starfaring)], [{ sys: 10, civ: 1 }, { sys: 20, civ: 1 }], YEAR + 2), [], 19).keys()]).toEqual([20])
  })

  test('a people that takes its home star back by force leaves a fight there', () => {
    const both = [person({}), person({ id: 2, seatHost: 120, homeSys: 20 })]
    const scene = new GuardScene()
    seen(scene, bookOf(both, [{ sys: 10, civ: 2 }, { sys: 11, civ: 1 }]))
    expect([...seen(scene, bookOf([both[0], { ...both[1], lostConflict: 1 }], [{ sys: 10, civ: 1 }, { sys: 11, civ: 1 }], YEAR + 1)).keys()]).toEqual([10])
  })

  describe('a home world watched', () => {
    const log = Float64Array.from([YEAR - 90, LOG.warEnded, 1, 2, 0])
    const watched: WatchedLog = { civ: 1, sysId: 10, slot: 2, log }
    const calm = person({ stage: STAGE.spacefaring })
    const shares = (sites: ReadonlyMap<number, GuardSite[]>, clock: number): number[] => (sites.get(10)?.[0].wrecks ?? []).map((w) => presence({ came: w.came, left: Infinity }, clock))
    const looked = (): GuardScene => {
      const scene = new GuardScene()
      seen(scene, bookOf([calm]), [row({ wars: 0 })], 50)
      seen(scene, bookOf([calm]), [row({ wars: 0 })], 50, watched)
      return scene
    }

    test('selected under pause it shows its old wrecks in full, and keeps them when it is let go', () => {
      const scene = looked()
      expect(shares(scene.sites, 50)).toEqual([1, 1])
      expect(shares(seen(scene, bookOf([calm]), [row({ wars: 0 })], 50.02), 50.02)).toEqual([1, 1])
    })

    test('a new war there puts them away, and its end leaves the newer ones, coming in', () => {
      const scene = looked()
      expect(shares(seen(scene, bookOf([calm], [], YEAR + 5), [row({})], 60), 60)).toEqual([])
      const sites = seen(scene, bookOf([calm], [], YEAR + 9), [row({ wars: 0 })], 70)
      expect(sites.get(10)![0].wrecks.map((w) => w.year)).toEqual([YEAR + 9, YEAR + 9])
      expect(shares(sites, 70)).toEqual([0, 0])
    })

    test('they go with the ruins, and when the year goes back', () => {
      expect(seen(looked(), bookOf([calm], [], YEAR - 90 + WORLD.ruinFadeYears)).size).toBe(0)
      expect(seen(looked(), bookOf([calm], [], YEAR - 1e6)).size).toBe(0)
    })

    test('only so many are kept, the last ones looked at', () => {
      const scene = looked()
      for (let k = 0; k < TOLD_KEPT; k++) {
        seen(scene, bookOf([calm]), [], 51 + k, { ...watched, sysId: 100 + k })
      }
      expect([...scene.sites.keys()].sort((a, b) => a - b)).toEqual(Array.from({ length: TOLD_KEPT }, (_, k) => 100 + k))
    })
  })

  test('with motion reduced all is there at once, for the clock stands', () => {
    const scene = new GuardScene()
    seen(scene, bookOf([person({})], SPLIT))
    const sites = seen(scene, bookOf([person({ pattern: PATTERN.civilWar })], SPLIT, YEAR + 1), [], 7, null, true)
    expect(sites.get(10)![0].ships.every((s) => s.came === -Infinity)).toBe(true)
  })
})
