import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { createCrumbPort, type CrumbWorld } from '../src/app/crumbPort'
import { RareBook } from '../src/app/rare/rareBook'
import { RareCensus } from '../src/app/rare/rareCensus'
import { discLoneName } from '../src/app/rare/birthDiscs'
import { FIRST_EVERY_S, LIST_EVERY_S } from '../src/app/rare/rare.constants'
import { RareFinder, type RareFinderDeps } from '../src/app/rare/rareFinder'
import { RareFirsts } from '../src/app/rare/rareFirsts'
import { goToRare } from '../src/app/rare/rareGo'
import { RARE_KINDS, type RareBody } from '../src/app/rare/rareKinds'
import { RareRoute } from '../src/app/rare/rareRoute'
import { rareLookOf } from '../src/app/rare/rareLooks'
import { WorldLookup, type WorldLookupDeps } from '../src/app/worldLookup'
import { COMPANION_SALT } from '../src/render/pairs'
import { discOf, fillDiscs } from '../src/render/birthDisc/discBook'
import { DUST_GONE } from '../src/render/birthDisc/disc.constants'
import { fillLoneDiscs } from '../src/render/birthDisc/loneBook'
import { NO_MARKS, starMarks } from '../src/render/rare/markBook'
import { Flag, Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems'
import { DISC_LASTS_S, DISC_WIDE_AU } from '../src/systems/birthDisc.constants'
import { hasTrojans, trojanSeed } from '../src/systems/trojans'
import { GalaxyList, type RarePart } from '../src/ui/galaxyList'
import { OnceKeys } from '../src/ui/onceKeys'
import { RARE_KIND_WORDS, type RareKind } from '../src/ui/rareKinds.constants'
import { tileAfter } from '../src/ui/rareTiles'
import type { FrameData } from '../src/worker/protocol'
import { StubElement, withStubDom } from './helpers/stubDom'

const SEED = 1
const SUN = 12
const HOLE = 9001
const LOST = 9002
const DEAD = 9003
const STARS = Array.from({ length: 160 }, (_, k) => 100 + k)

type Scene = Parameters<Parameters<typeof withFinder>[0]>[0]

interface Row { id: number; kind?: number; mass?: number; x?: number; flags?: number; pair?: [number, number]; sep?: number; sys?: number; hole?: number; age?: number }

function frameOf(rows: Row[], time = 200): FrameData {
  const col = (of: (r: Row) => number): Float64Array => Float64Array.from(rows, of)
  return {
    count: rows.length, time, period: 100000, kind: col((r) => r.kind ?? Kind.Star), id: col((r) => r.id), x: col((r) => r.x ?? r.id), y: col(() => 0), vx: col(() => 0), vy: col(() => 0),
    mass: col((r) => r.mass ?? SUN), age: col((r) => r.age ?? 400), life: col(() => 0.2), flags: col((r) => r.flags ?? 0), sysId: col((r) => r.sys ?? -1), sysHit: col(() => 0), rot: col(() => 0), rotAge: col(() => 0), z: col(() => 1), holeState: col((r) => r.hole ?? 0), rogueIdx: col(() => 0), progenitor: col(() => 0),
    pairStage: col((r) => (r.pair === undefined ? 0 : 1)), pairMassA: col((r) => r.pair?.[0] ?? 0), pairMassB: col((r) => r.pair?.[1] ?? 0), pairSep: col((r) => (r.pair === undefined ? 0 : r.sep ?? 0.05)),
  } as unknown as FrameData
}

const UNIVERSE: Row[] = [
  ...STARS.map((id, k): Row => (k % 4 === 1 ? { id, mass: 1.9 * SUN, pair: [SUN, 0.9 * SUN] } : { id })),
  { id: 700, mass: 0.05 * SUN },
  { id: 701, mass: 1.05 * SUN, pair: [SUN, 0.05 * SUN], sep: 400 },
  { id: DEAD, kind: Kind.WhiteDwarf, sys: STARS[0] },
  { id: LOST, kind: Kind.Planet, flags: Flag.Rogue, sys: STARS.find((id) => systemOfStar(SEED, id).planets.length > 0) },
  { id: HOLE, kind: Kind.BlackHole, hole: 3 },
]

const only = (id: number, planet: number | null = null, sun: 0 | 1 | null = null): RareBody => ({ id, planet, sun, x: id, y: 0 })
const ids = (bodies: readonly RareBody[] | undefined): number[] => (bodies ?? []).map(({ id }) => id)
const whole = (frame: FrameData, members: number[][] = []): RareCensus => {
  const census = new RareCensus(SEED, () => members.map((m) => ({ members: new Set(m) })) as never)
  expect(census.step(frame, Infinity, () => 0)).toBe(true)
  return census
}

beforeEach(() => starMarks.clear())
afterEach(() => {
  starMarks.clear()
  fillLoneDiscs(frameOf([]) as never, 0, SEED)
})

describe('the look at a universe for its rare things', () => {
  test('finds a brown dwarf alone and one of a pair, by the star it is', () => {
    const brown = whole(frameOf(UNIVERSE)).lists.get('brown')
    expect(brown).toContainEqual(only(700))
    expect(brown).toContainEqual(only(701, null, 1))
    expect(brown?.length).toBe(2)
  })

  test('worlds of two suns count once a system, those of a dead sun by their remnant', () => {
    const lists = whole(frameOf(UNIVERSE)).lists
    const two = ids(lists.get('twoSuns'))
    expect(two.length).toBeGreaterThan(0)
    expect(new Set(two).size).toBe(two.length)
    expect(two.every((id) => UNIVERSE.find((row) => row.id === id)?.pair !== undefined)).toBe(true)
    expect(ids(lists.get('deadSun')).every((id) => id === DEAD)).toBe(true)
  })

  test('a giant in a great birth disc counts there and not among the birth discs', () => {
    const born = (mass: number): RareCensus => {
      const frame = Object.assign(frameOf(STARS.map((id) => ({ id, mass }))), { sysBornAt: new Float64Array(STARS.length).fill(180) })
      fillDiscs(frame as never, frame.time, SEED)
      return whole(frame)
    }
    const across = ({ id, planet }: RareBody): number => 2 * discOf(systemOfStar(SEED, id).planets.find(({ index }) => index === planet)!)!.reach
    const wide = ({ id, planet }: RareBody): boolean => systemOfStar(SEED, id).planets.find(({ index }) => index === planet)!.wide === true
    const plain = born(SUN).lists
    expect(plain.get('greatDisc')!.length).toBeGreaterThan(0)
    expect(plain.get('greatDisc')!.every(wide)).toBe(true)
    expect(plain.get('bornDisc')!.length).toBeGreaterThan(5)
    const { lists } = born(0.05)
    expect(lists.get('greatDisc')!.length).toBeGreaterThan(0)
    expect(lists.get('greatDisc')!.every((body) => across(body) > DISC_WIDE_AU[0])).toBe(true)
    expect(lists.get('bornDisc')!.every((body) => across(body) <= DISC_WIDE_AU[0])).toBe(true)
    fillDiscs(frameOf([]) as never, 0, SEED)
  })

  test('a giant whose orbit two swarms share, by what its card and its drawing weigh the star at', () => {
    const frame = frameOf(UNIVERSE)
    const lookup = lookupOf(frame)
    const shared = whole(frame).lists.get('trojans') ?? []
    expect(shared.length).toBeGreaterThan(5)
    const seen = new Set(shared.map(({ id, planet }) => `${id}|${planet}`))
    for (const id of STARS) {
      const at = frame.id.indexOf(id)
      for (const planet of lookup.hostAt(frame, at).planets) {
        if (seen.has(`${id}|${planet.index}`)) {
          expect(hasTrojans(planet, frame.mass[at])).toBe(true)
        }
      }
    }
  })

  test('a lost world, and a hole that is in no galaxy and no heart of one', () => {
    const frame = frameOf(UNIVERSE)
    expect(ids(whole(frame).lists.get('lost'))).toEqual([LOST])
    expect(whole(frame).lists.has('hole')).toBe(false)
    expect(ids(whole(frame, [[100]]).lists.get('hole'))).toEqual([HOLE])
    expect(whole(frame, [[100], [HOLE]]).lists.has('hole')).toBe(false)
    const central = frameOf(UNIVERSE.map((row) => (row.id === HOLE ? { ...row, hole: 1 } : row)))
    expect(whole(central, [[100]]).lists.has('hole')).toBe(false)
  })

  test('what stars wear is listed under its own kind and no other', () => {
    const at = [['bow', 'runaway'], ['soot', 'carbon'], ['disc', 'spun'], ['dust', 'dusted']] as const
    starMarks.aim(new Map(at.map(([mark], k) => [STARS[k * 4], { ...NO_MARKS, [mark]: 1 }])))
    starMarks.step(0)
    const lists = whole(frameOf(UNIVERSE)).lists
    expect(at.map(([, kind]) => ids(lists.get(kind)))).toEqual(at.map((_, k) => [STARS[k * 4]]))
  })

  test('in slices it finds the same as at once', () => {
    const frame = frameOf(UNIVERSE)
    const census = new RareCensus(SEED, () => [])
    let clock = 0
    let steps = 1
    while (!census.step(frame, 1, () => (clock += 0.6))) {
      steps++
    }
    expect(steps).toBeGreaterThan(20)
    expect([...census.lists]).toEqual([...whole(frame).lists])
  })

  test('every kind has a name, a tip and a word for its first', () => {
    expect(RARE_KINDS.map(({ kind }) => kind).sort()).toEqual(Object.keys(RARE_KIND_WORDS).sort() as RareKind[])
  })
})

describe('the book of rare things', () => {
  test('waits for what stars wear, looks again only now and then, and starts anew when time goes back', () => {
    const book = new RareBook(SEED, () => [], () => 0)
    book.step(frameOf(UNIVERSE), 0)
    expect(book.looks).toBe(0)
    starMarks.aim(new Map())
    book.step(frameOf(UNIVERSE), 1)
    expect([book.looks, book.of('lost').length]).toEqual([1, 1])
    book.step(frameOf([]), 1 + LIST_EVERY_S / 2)
    expect(book.of('lost').length).toBe(1)
    book.step(frameOf([]), 1 + LIST_EVERY_S)
    expect(book.of('lost').length).toBe(0)
    book.step(frameOf(UNIVERSE, 50), 1.1 + LIST_EVERY_S)
    expect(book.of('lost').length).toBe(1)
  })
})

describe('the way through one kind', () => {
  const four = [only(1), only(2), only(3), only(4)]
  const there = (): boolean => true
  const begun = (): RareRoute => {
    const route = new RareRoute()
    route.begin('tailed', four, ({ id }) => id, null, () => false)
    return route
  }

  test('begins with what the tile shows, goes on to the nearest and ends where the player is', () => {
    const route = new RareRoute()
    route.begin('tailed', four, ({ id }) => 10 - id, only(2), ({ id }) => id === 4)
    expect([1, 2, 3, 4, 5].map(() => route.step(1, there)?.id)).toEqual([2, 3, 1, 4, 2])
    expect(route.at).toBe(1)
    expect(route.step(-1, there)?.id).toBe(4)
  })

  test('back from the start is the last one', () => {
    expect(begun().step(-1, there)?.id).toBe(4)
  })

  test('one that is gone is passed over, and none is nowhere', () => {
    const route = begun()
    expect(route.step(1, ({ id }) => id === 3)?.id).toBe(3)
    expect(route.step(1, () => false)).toBeNull()
    expect(route.stop?.id).toBe(3)
  })

  test('keeps its place while others come and go', () => {
    const route = begun()
    route.step(1, there)
    route.step(1, there)
    route.sync([only(2), only(4), only(9)])
    expect([route.at, route.stop?.id]).toEqual([1, 2])
    expect([1, 2, 3].map(() => route.step(1, there)?.id)).toEqual([4, 9, 2])
  })

  test('is at none once its stop has left the list', () => {
    const route = begun()
    route.step(1, there)
    route.step(1, there)
    route.sync([only(1), only(3)])
    expect([route.at, route.stop]).toEqual([0, null])
  })
})

describe('the first of each kind', () => {
  const near = (bodies: readonly RareBody[]): RareBody | null => bodies[0] ?? null
  const there = (kind: RareKind): readonly RareBody[] => (kind === 'spun' ? [] : [only(5)])

  test('is told once, one at a time, and never of a kind there is none of', () => {
    const firsts = new RareFirsts(new OnceKeys())
    expect(firsts.next(['spun', 'brown', 'tailed'], there, near, 0)?.message.text).toBe(RARE_KIND_WORDS.brown.first)
    expect(firsts.next(['spun', 'brown', 'tailed'], there, near, FIRST_EVERY_S - 1)).toBeNull()
    expect(firsts.next(['spun', 'brown', 'tailed'], there, near, FIRST_EVERY_S)?.kind).toBe('tailed')
    expect(firsts.next(['spun', 'brown', 'tailed'], there, near, 9 * FIRST_EVERY_S)).toBeNull()
  })

  test('is not told again after a reload', () => {
    const onces = new OnceKeys()
    new RareFirsts(onces).next(['brown'], there, near, 0)
    const reloaded = new OnceKeys()
    reloaded.load(JSON.parse(JSON.stringify(onces.list())))
    expect(new RareFirsts(reloaded).next(['brown'], there, near, 0)).toBeNull()
  })
})

describe('going to a rare thing', () => {
  const went = (kind: RareKind, body: RareBody, state = 'present'): string[] => {
    const log: string[] = []
    const note = (name: string) => (...args: unknown[]): void => void log.push([name, ...args].join(' ').trim())
    goToRare({ selector: { selectStar: note('star'), selectPlanet: note('planet') }, cam: { dive: note('dive'), flyToSelection: note('fly'), glideToPlanet: note('glide'), back: { rememberOnce: note('keep') } }, lookup: { slotOfStar: (_: number, planet: number) => ({ state, planet: { index: planet, name: 'bc'[planet] } }) } } as never, kind, body)
    return log
  }

  test('a world is chosen itself, worlds of two suns by their star, a star of a pair by its side, one alone is flown to', () => {
    expect(went('tailed', only(7, 1))).toEqual(['planet 7 1 c', 'dive'])
    expect(went('trojans', only(7, 1))).toEqual(['planet 7 1 c', 'keep', 'glide'])
    expect(went('twoSuns', only(7, 1))).toEqual(['star 7', 'dive'])
    expect(went('brown', only(7, null, 1))).toEqual(['star 7 1', 'dive'])
    expect(went('lost', only(7))).toEqual(['star 7', 'keep', 'fly'])
    expect(went('tailed', only(7, 1), 'engulfed')).toEqual(['star 7', 'dive'])
  })
})

describe('the pictures', () => {
  test('a body, its world, or its world under its sun; nothing of what is gone', () => {
    const frame = frameOf(UNIVERSE)
    const lookup = lookupOf(frame)
    const lists = whole(frame, [[100]]).lists
    const look = (kind: RareKind): string[] | null => {
      const seen = rareLookOf(SEED, frame, lookup, kind, lists.get(kind)![0], 0)
      return seen === null ? null : Object.keys(seen).sort()
    }
    expect([look('brown'), look('trojans'), look('twoSuns'), look('lost'), look('hole')]).toEqual([['star'], ['star', 'swarms', 'world'], ['star', 'world'], ['world'], ['star']])
    expect(rareLookOf(SEED, frame, lookup, 'brown', only(5), 0)).toBeNull()
    const swarmed = rareLookOf(SEED, frame, lookup, 'trojans', lists.get('trojans')![0], 0)
    expect([Object.keys(swarmed!).sort(), swarmed!.swarms]).toEqual([['star', 'swarms', 'world'], trojanSeed(swarmed!.world!.planet)])
  })

  test('a lost world is read by the name it has now, as its card reads it: a giant is coloured by its name', () => {
    const frame = frameOf(UNIVERSE)
    const named = lookupOf(frame, (name) => `Quiyadra ${name}`)
    expect(rareLookOf(SEED, frame, named, 'lost', only(LOST), 0)?.world?.planet.name).toStartWith('Quiyadra')
  })
})

function lookupOf(frame: FrameData, called = (name: string): string => name): WorldLookup {
  return new WorldLookup({ seed: SEED, client: { latest: frame }, naming: { hostSpecOf: (sys: number) => ({ ...systemOfStar(SEED, sys), planets: systemOfStar(SEED, sys).planets.map((p) => ({ ...p, name: called(p.name) })) }) }, names: { recordOfBody: () => undefined }, galaxies: { galaxyNameOfBody: () => undefined }, rogueCauses: { get: () => undefined } } as unknown as WorldLookupDeps)
}

describe('a lost world in the breadcrumb', () => {
  test('has the name the player gave it, as on its card, else the one of its lost star', () => {
    const titleOf = (given: string | undefined): string => {
      const naming = { rogueTitle: (_: number, __: number, fallback: string) => given ?? fallback, bodyTitle: () => 'a star' }
      return createCrumbPort({ naming, lookup: lookupOf(frameOf(UNIVERSE)), latest: () => frameOf(UNIVERSE), rogueCauses: { get: () => ({ origin: 'Azar' }) } } as unknown as CrumbWorld).bodyTitle(LOST)
    }
    expect(titleOf('Quiyadra')).toBe('Quiyadra')
    expect(titleOf(undefined)).toBe('Rogue planet · Azar b')
  })
})

describe('under the pointer', () => {
  test('a rare star is called what it is, each star of a pair by itself', () => {
    const frame = frameOf(UNIVERSE)
    const lookup = lookupOf(frame)
    const at = (id: number): number => frame.id.indexOf(id)
    expect(lookup.hoverOf(frame, at(700))).toContain('Brown dwarf')
    expect(lookup.hoverOf(frame, at(701), 1)).toContain('Brown dwarf')
    expect(lookup.hoverOf(frame, at(701), 0)).not.toContain('Brown dwarf')
    starMarks.aim(new Map([[STARS[0], { ...NO_MARKS, dust: 1 }], [701, { ...NO_MARKS, bow: 1 }], [701 ^ COMPANION_SALT, { ...NO_MARKS, dust: 1 }]]))
    starMarks.step(0)
    expect(lookup.hoverOf(frame, at(STARS[0]))).toContain('dusted')
    expect(lookup.hoverOf(frame, at(STARS[2]))).not.toContain('dusted')
    expect(lookup.hoverOf(frame, at(701), 0)).toContain('runaway')
    expect(lookup.hoverOf(frame, at(701), 1)).toContain('dusted')
  })
})

describe('the arrows on the tiles', () => {
  test('stay in their row at its ends, reach a short last row, and leave by top and bottom', () => {
    expect([tileAfter(0, -1, 0, 9, 7), tileAfter(8, 1, 0, 9, 7), tileAfter(3, 1, 0, 9, 7)]).toEqual([0, 8, 4])
    expect([tileAfter(1, 0, 1, 9, 7), tileAfter(5, 0, 1, 9, 7), tileAfter(8, 0, 1, 9, 7), tileAfter(8, 0, -1, 9, 7), tileAfter(3, 0, -1, 9, 7)]).toEqual([8, 8, null, 1, null])
  })
})

/* The finder as main wires it, on the stub page. */
function withFinder(run: (scene: { list: GalaxyList; finder: RareFinder; frame: FrameData; key: (key: string) => void; heard: () => boolean; become: (rows: Row[]) => void; log: string[]; toasts: { text: string; picture: unknown; click: () => void }[]; chosen: { star: number | null; trail: number[] }; camera: { x: number; y: number }; tick: (s: number) => void }) => void): void {
  const g = globalThis as { window?: unknown; ImageData?: unknown }
  const held = g.window
  let onKey: ((event: unknown) => void) | null = null
  g.window = { addEventListener: (_: string, act: (event: unknown) => void) => void (onKey = act), removeEventListener: () => void (onKey = null) }
  try {
    withStubDom((root) => {
      const frame = frameOf(UNIVERSE.filter((row) => row.id >= 700))
      const client = { latest: frame }
      const log: string[] = []
      const toasts: { text: string; picture: unknown; click: () => void }[] = []
      const chosen: { star: number | null; trail: number[] } = { star: null, trail: [] }
      const select = (id: number): void => {
        chosen.trail = []
        chosen.star = id
        log.push(`${id}`)
      }
      const camera = { x: 0, y: 0 }
      starMarks.aim(new Map())
      const finder = new RareFinder({
        seed: SEED, tips: { show: () => {}, hide: () => {} }, book: new RareBook(SEED, () => [{ members: new Set([700]) }] as never), firsts: new RareFirsts(new OnceKeys()), camera, client, lookup: lookupOf(frame),
        toasts: { push: (messages: { text: string; picture?: unknown }[], click: () => void) => void toasts.push({ text: messages[0].text, picture: messages[0].picture, click }) },
        selector: { selectStar: select, selectPlanet: select, snapshot: () => ({ star: chosen.star }), cameFrom: (id: number) => chosen.trail.includes(id) }, cam: { dive: () => {}, flyToSelection: () => {}, back: { rememberOnce: () => {} } },
      } as unknown as RareFinderDeps)
      const list = new GalaxyList(root as never, () => {}, finder.part as RarePart)
      finder.join(list)
      const key = (name: string): void => onKey?.({ key: name, preventDefault: () => {}, stopPropagation: () => {} })
      let now = 0
      const tick = (s: number): void => {
        for (let k = 0; k < s * 10; k++) {
          finder.refresh((now += 100), client.latest)
        }
      }
      run({ list, finder, frame, key, heard: () => onKey !== null, become: (rows) => void (client.latest = frameOf(rows)), log, toasts, chosen, camera, tick })
    })
  } finally {
    g.window = held
  }
}

const tilesOf = (list: GalaxyList): StubElement[] => (list.node as unknown as StubElement).find((node) => node.dataset.kind !== undefined)

describe('the finder', () => {
  test('has a tile only for what there is, with how many', () => {
    withFinder(({ list, tick }) => {
      list.toggle()
      tick(1)
      const said = tilesOf(list).map((tile) => tile.attributes['aria-label'])
      expect(said).toContain('Brown dwarf 2')
      expect(said).toContain('Lone hole 1')
      expect(said.some((one) => one.startsWith('Carbon'))).toBe(false)
    })
  })

  const tileOf = (list: GalaxyList, kind: string): StubElement => tilesOf(list).find((tile) => tile.dataset.kind === kind)!
  const inBar = (list: GalaxyList, name: string): StubElement => (list.node as unknown as StubElement).find((node) => node.className.split(' ')[0] === name)[0]
  const opened = ({ list, tick }: Scene, kind: string): void => {
    list.toggle()
    tick(1)
    tileOf(list, kind).click()
  }
  /* A key pressed with one of the bar's buttons in focus: whether the bar took it. */
  const onBar = (list: GalaxyList, key: string, held = {}): boolean => {
    let taken = false
    inBar(list, 'rare-step').fire('keydown', { key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, preventDefault: () => (taken = true), stopPropagation: () => {}, ...held })
    return taken
  }

  test('a tile flies to one and folds the list to a bar, its buttons step on, and the bar goes with the choice', () => {
    withFinder((scene) => {
      const { list, tick, log, chosen } = scene
      opened(scene, 'brown')
      expect([list.folded, log]).toEqual([true, ['700']])
      expect([onBar(list, 'ArrowRight'), onBar(list, 'ArrowLeft'), onBar(list, 'ArrowRight')]).toEqual([true, true, true])
      expect(log).toEqual(['700', '701', '700', '701'])
      tick(1)
      expect(tileOf(list, 'brown').attributes['aria-selected']).toBe('false')
      expect(list.toggle()).toBe(true)
      tick(1)
      expect(tileOf(list, 'brown').attributes['aria-selected']).toBe('true')
      tileOf(list, 'brown').click()
      expect(list.folded).toBe(true)
      chosen.star = 1
      tick(1)
      expect(list.isOpen).toBe(false)
    })
  })

  test('with the bar up no key of the page is heard, whatever has the focus: a name being written, a slider, another button', () => {
    withFinder((scene) => {
      const { list, heard, key, log, tick } = scene
      list.toggle()
      expect(heard()).toBe(true)
      list.toggle()
      expect(heard()).toBe(false)
      opened(scene, 'brown')
      expect(heard()).toBe(false)
      for (const name of ['Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp']) {
        key(name)
      }
      expect(log).toEqual(['700'])
      list.toggle()
      expect(heard()).toBe(true)
      tick(1)
      tileOf(list, 'brown').click()
      list.close()
      expect(heard()).toBe(false)
    })
  })

  test('on its own buttons it takes the plain arrows alone: Enter is the click of the button, and held keys are not its own', () => {
    withFinder((scene) => {
      const { list, log } = scene
      opened(scene, 'brown')
      expect(['Enter', 'ArrowUp', ' '].map((key) => onBar(list, key))).toEqual([false, false, false])
      expect(['altKey', 'metaKey', 'ctrlKey', 'shiftKey'].map((held) => onBar(list, 'ArrowLeft', { [held]: true }))).toEqual([false, false, false, false])
      expect(log).toEqual(['700'])
    })
  })

  const DWARFS = [700, 710, 720, 730].map((id): Row => ({ id, mass: 0.05 * SUN }))

  test('one that is rare no longer keeps the bar, and the way goes on from it to the nearest', () => {
    withFinder((scene) => {
      const { list, become, tick, log } = scene
      become(DWARFS)
      opened(scene, 'brown')
      expect(log).toEqual(['700'])
      become([{ id: 700 }, ...DWARFS.slice(1)])
      tick(3 * LIST_EVERY_S)
      expect(list.folded).toBe(true)
      expect(inBar(list, 'rare-step-count').textContent).toBe('3')
      onBar(list, 'ArrowRight')
      expect(log).toEqual(['700', '710'])
      tick(1)
      expect(inBar(list, 'rare-step-count').textContent).toBe('1/3')
    })
  })

  test('a disc that has begun to fade is off the list, and no flight goes to it before the next look either; its card still tells of it', () => {
    withFinder((scene) => {
      const { list, become, tick, log } = scene
      const discs = (...parts: number[]): void => {
        const rows = parts.map((part, k): Row => ({ id: 700 + 10 * k, mass: 0.05 * SUN, age: part * DISC_LASTS_S }))
        become(rows)
        fillLoneDiscs(frameOf(rows) as never, 200, SEED)
      }
      const fading = DUST_GONE[0] + 0.02
      discs(0.3, 0.8, 0.3, fading)
      opened(scene, 'dwarfDisc')
      expect(inBar(list, 'rare-step')).toBeDefined()
      expect(log).toEqual(['700'])
      discs(0.3, fading, 0.3, fading)
      onBar(list, 'ArrowRight')
      expect(log).toEqual(['700', '720'])
      tick(3 * LIST_EVERY_S)
      expect(inBar(list, 'rare-step-count').textContent).toBe('2/2')
      expect(discLoneName(710, false)).not.toBeNull()
      discs(fading, fading, fading, fading)
      tick(3 * LIST_EVERY_S)
      list.toggle()
      tick(1)
      expect(tileOf(list, 'dwarfDisc')).toBeUndefined()
    })
  })

  test('the bar goes on with what its body became, twice over, and closes at a choice of the player', () => {
    withFinder((scene) => {
      const { list, become, tick, log, chosen, camera } = scene
      become(DWARFS)
      opened(scene, 'brown')
      become([{ id: 705 }, ...DWARFS.slice(1)])
      Object.assign(chosen, { star: 705, trail: [700] })
      tick(0.1)
      expect(list.folded).toBe(true)
      become([{ id: 706 }, ...DWARFS.slice(1)])
      Object.assign(chosen, { star: 706, trail: [700, 705] })
      tick(3 * LIST_EVERY_S)
      expect(list.folded).toBe(true)
      expect(inBar(list, 'rare-step-count').textContent).toBe('3')
      camera.x = 735
      onBar(list, 'ArrowRight')
      expect(log).toEqual(['700', '730'])
      tick(0.1)
      expect(list.folded).toBe(true)
      Object.assign(chosen, { star: 720, trail: [] })
      tick(0.1)
      expect(list.isOpen).toBe(false)
    })
  })

  test('from a body that has left the list the way begins anew, nearest first from where the player is by now', () => {
    withFinder((scene) => {
      const { list, become, camera, tick, log } = scene
      become(DWARFS)
      opened(scene, 'brown')
      become([{ id: 700 }, ...DWARFS.slice(1)])
      tick(3 * LIST_EVERY_S)
      camera.x = 735
      onBar(list, 'ArrowRight')
      onBar(list, 'ArrowRight')
      expect(log).toEqual(['700', '730', '720'])
    })
  })

  test('a second tile flies to the body it shows, also with the first one still chosen and another nearer by now', () => {
    withFinder((scene) => {
      const { list, become, camera, tick, log, chosen } = scene
      become([...DWARFS, { id: 800, kind: Kind.BlackHole, hole: 3 }, { id: 900, kind: Kind.BlackHole, hole: 3 }])
      opened(scene, 'brown')
      list.toggle()
      tick(1)
      camera.x = 905
      expect(chosen.star).toBe(700)
      tileOf(list, 'hole').click()
      expect(log).toEqual(['700', '800'])
      onBar(list, 'ArrowRight')
      expect(log).toEqual(['700', '800', '900'])
    })
  })

  test('what comes and goes while the bar is up is counted at the next look', () => {
    withFinder((scene) => {
      const { list, become, tick, log } = scene
      become(DWARFS.slice(0, 2))
      opened(scene, 'brown')
      tick(1)
      expect(inBar(list, 'rare-step-count').textContent).toBe('1/2')
      become([DWARFS[0], DWARFS[2], DWARFS[3]])
      tick(3 * LIST_EVERY_S)
      expect(inBar(list, 'rare-step-count').textContent).toBe('1/3')
      onBar(list, 'ArrowRight')
      onBar(list, 'ArrowRight')
      expect(log).toEqual(['700', '720', '730'])
    })
  })

  test('one of a pair that has just broken is passed over', () => {
    withFinder((scene) => {
      const { list, become, log } = scene
      opened(scene, 'brown')
      become([{ id: 700, mass: 0.05 * SUN }, { id: 701, mass: SUN }])
      onBar(list, 'ArrowRight')
      expect(log).toEqual(['700', '700'])
    })
  })

  test('the heading says what the tile pointed at is, else the one of the keys, else the one the player is at', () => {
    withFinder(({ list, tick, key }) => {
      list.toggle()
      tick(1)
      const said = (): string => (list.node as unknown as StubElement).find((node) => node.className === 'rare-said')[0].textContent
      const tile = (kind: string): StubElement => tilesOf(list).find((one) => one.dataset.kind === kind)!
      expect(said()).toBe('')
      tile('brown').fire('pointerenter')
      expect(said()).toBe(RARE_KIND_WORDS.brown.tip)
      tile('brown').fire('pointerleave')
      expect(said()).toBe('')
      key('ArrowUp')
      expect(said()).toBe(RARE_KIND_WORDS[tilesOf(list).at(-1)!.dataset.kind as RareKind].tip)
      tile('brown').click()
      list.toggle()
      tick(1)
      expect(said()).not.toBe('')
      expect(tilesOf(list).every((one) => one.dataset.tip === undefined)).toBe(true)
    })
  })

  test('the pictures are made while the panel is closed, a step a frame, and none is made twice', () => {
    withFinder(({ finder, tick }) => {
      const made: string[] = []
      const { tiles } = finder.part
      const real = tiles.pictureOf.bind(tiles)
      tiles.pictureOf = (kind) => {
        made.push(kind)
        return real(kind)
      }
      tick(20)
      const [kinds, steps] = [new Set(made), made.length]
      expect(kinds.has('brown') && kinds.has('hole') && kinds.has('lost')).toBe(true)
      tick(10)
      expect(made.length).toBe(steps)
    })
  })

  test('the keys go down to the tiles and choose one', () => {
    withFinder(({ list, tick, key, log }) => {
      list.toggle()
      tick(1)
      key('ArrowDown')
      key('Enter')
      expect(log.length).toBe(1)
      expect(list.folded).toBe(true)
    })
  })

  test('the first of each kind has one toast with its picture, also with the list closed, and a click goes there', () => {
    withFinder(({ toasts, tick, log }) => {
      tick(1)
      expect(toasts.map(({ text }) => text)).toEqual([RARE_KIND_WORDS.brown.first])
      expect(toasts[0].picture).toBeInstanceOf(StubElement)
      toasts[0].click()
      expect(log).toEqual(['700'])
      tick(10 * FIRST_EVERY_S)
      const said = toasts.map(({ text }) => text)
      expect(said).toContain(RARE_KIND_WORDS.lost.first)
      expect(new Set(said).size).toBe(said.length)
    })
  })

  test('a click on the word of a first goes to the nearest that is still so', () => {
    withFinder(({ become, toasts, tick, log }) => {
      become(DWARFS)
      tick(1)
      become([{ id: 700 }, ...DWARFS.slice(1)])
      tick(3 * LIST_EVERY_S)
      toasts[0].click()
      expect(log).toEqual(['710'])
      become([{ id: 700 }])
      tick(3 * LIST_EVERY_S)
      toasts[0].click()
      expect(log).toEqual(['710', '700'])
    })
  })
})
