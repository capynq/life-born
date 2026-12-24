import { afterEach, describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { SightScene } from '../src/app/sightScene'
import { SystemTags } from '../src/app/systemTags'
import { ART_SCALE } from '../src/config'
import { yearOfStep } from '../src/engine/civClock'
import { epitaphsOf, rowsOf } from '../src/features/civs/frame'
import { addDisc, clearDiscs } from '../src/render/craftDiscs'
import { Framebuffer } from '../src/render/framebuffer'
import { EASE_S } from '../src/render/guard/guard.constants'
import { ROLE, tonesOf } from '../src/render/ships/inks'
import { cutPieces } from '../src/render/ships/polyPicture'
import { familyOf } from '../src/render/ships/family'
import { coldPicture } from '../src/render/sights/coldPicture'
import { clearSights, drawSight, forgetSights, sightDiscs, sightMarks, type SightView } from '../src/render/sights/drawSight'
import { ODD_HULLS, type OddKey } from '../src/render/sights/oddHulls'
import { livingSight, lostSight, type LostFacts, type SeatFacts, type SightSite } from '../src/render/sights/sightRule'
import { COLD, COURSES, DERELICT_ONE_IN, DERELICT_YEARS, FLEET_SHIPS, RUSTS, SIGHT, SUNS } from '../src/render/sights/sights.constants'
import { END, OPTION, STAGE, TP } from '../src/systems/civ/config'
import { advance } from '../src/systems/civ/loop'
import { createWorld } from '../src/systems/civ/world'
import { PATTERN } from '../src/systems/civ/patterns'
import { WORLD } from '../src/systems/world/config'
import { NOD_TEXT } from '../src/ui/nodText'
import { allocateFrame } from '../src/worker/frameData'
import type { FrameData } from '../src/worker/protocol'
import { foundingPlan, galaxyGraph, queuePlan, STEPS_PER_MIN } from './helpers/civGraph'

/* Rare sights (LB-143, step 10): who has one, and how it flies. */

const S = 320
const YEAR = 1e10
const people = (p: Partial<SeatFacts> = {}): SeatFacts => ({ id: 4, slot: 2, stage: STAGE.starfaring, pattern: PATTERN.golden, patternStart: 9e9, hue: 2, odd: null, ...p })
const lost = (p: Partial<LostFacts> = {}): LostFacts => ({ id: 4, slot: 2, ended: YEAR - 1e8, stars: true, joined: -1, ascended: false, heirs: false, hue: 2, odd: null, ...p })
const site = (p: Partial<SightSite> = {}): SightSite => ({ kind: SIGHT.fleet, slot: 2, civ: 4, hue: 2, odd: null, ships: 5, came: -Infinity, left: Infinity, ...p })
const KINDS: readonly SightSite[] = [site(), site({ kind: SIGHT.odd, odd: 'worm', ships: 1 }), site({ kind: SIGHT.derelict, ships: 1 }), site({ kind: SIGHT.derelict, odd: 'chair', ships: 1 })]

function shot(s: SightSite, p: Partial<SightView> = {}, r = 48): { fb: Framebuffer; written: number } {
  const fb = new Framebuffer(S, S)
  clearDiscs()
  clearSights()
  const at = { x: S / 2, y: S / 2, r }
  const v: SightView = { seed: 9, sysId: 3, at, disc: addDisc(at.x, at.y, r), light: 1, zoom: 27000, alpha: 1, clock: 12, ...p }
  return { fb, written: drawSight(fb, s, v, false) + drawSight(fb, s, v, true) }
}

afterEach(() => {
  clearDiscs()
  forgetSights()
})

describe('who has one', () => {
  test('a fleet flies only in a golden age of a people in space', () => {
    expect(livingSight(people())?.kind).toBe(SIGHT.fleet)
    expect(livingSight(people({ stage: STAGE.spacefaring, pattern: PATTERN.homeGolden }))?.kind).toBe(SIGHT.fleet)
    for (const p of [{ pattern: PATTERN.civilWar }, { stage: STAGE.worldwide, pattern: PATTERN.homeGolden }, { stage: STAGE.ended }, { slot: -1 }]) {
      expect(livingSight(people(p))).toBeNull()
    }
    const sizes = new Set(Array.from({ length: 60 }, (_, id) => livingSight(people({ id }))!.ships))
    expect([...sizes].sort()).toEqual([FLEET_SHIPS[0], 4, FLEET_SHIPS[1]])
    expect(livingSight(people())).toEqual(livingSight(people()))
  })

  test('a famous people has its flagship from the space age on, and no fleet beside it', () => {
    expect(livingSight(people({ odd: 'cube' }))).toMatchObject({ kind: SIGHT.odd, odd: 'cube', ships: 1 })
    expect(livingSight(people({ odd: 'cube', stage: STAGE.worldwide }))).toBeNull()
  })

  test('a cold hull waits until ruins are gone, and few star peoples leave one', () => {
    const ids = Array.from({ length: 900 }, (_, id) => id)
    const left = ids.filter((id) => lostSight(9, lost({ id }), YEAR) !== null)
    expect(Math.abs(left.length / ids.length - 1 / DERELICT_ONE_IN)).toBeLessThan(0.05)
    const id = left[0]
    const at = (p: Partial<LostFacts>): boolean => lostSight(9, lost({ id, ...p }), YEAR) !== null
    expect([at({ ended: YEAR - WORLD.ruinFadeYears + 1 }), at({ ended: YEAR - WORLD.ruinFadeYears }), at({ ended: YEAR - DERELICT_YEARS })]).toEqual([false, true, false])
    expect([at({ stars: false }), at({ joined: 3 }), at({ slot: -1 })]).toEqual([false, false, false])
    expect([at({ ascended: true }), at({ heirs: true })]).toEqual([false, false])
  })

  test('in the model none is left by a people that ascended or by one that lives on in others', () => {
    let [ascended, split, hulls] = [0, 0, 0]
    for (const seed of [1, 2, 3]) {
      const graph = galaxyGraph(seed + 2, 500, 90)
      const w = createWorld(seed, graph, 33 * STEPS_PER_MIN - 5)
      queuePlan(w, foundingPlan(seed, graph, 90, 33, 90), yearOfStep)
      for (let step = 33 * STEPS_PER_MIN; step <= 130 * STEPS_PER_MIN; step += 40) {
        advance(w, yearOfStep(step))
      }
      const read = new CivBook()
      const frame = { ...allocateFrame(1), count: 0, simTime: 0, worldYear: w.civYear, civRows: rowsOf({ host: new Float64Array(w.graph.sys.length) } as never, w), civEpitaphs: epitaphsOf(w) } as unknown as FrameData
      read.read(frame)
      const gone = [...read.epitaphs.values()]
      expect(gone.length).toBeGreaterThan(50)
      for (const e of gone) {
        const scene = new SightScene(seed, () => null)
        const book = { civs: read.civs, epitaphs: read.epitaphs, rev: 1, worldYear: e.ended + 1e8, sysOfHost: () => -1 } as unknown as Book
        const rose = w.civs[e.id].tpOutcome[TP.brink] === OPTION.ascend && e.cause === END.self
        const lives = w.civs.some((c) => c.parent === e.id && (c.stage !== STAGE.ended || c.ended > e.ended))
        ascended += rose ? 1 : 0
        split += lives ? 1 : 0
        scene.sync(book, new Map(), { hueOf: () => 3, changes: 0 }, 0, true)
        const mine = scene.sites.get(e.homeSys)?.civ === e.id
        hulls += mine ? 1 : 0
        expect(mine && (rose || lives)).toBe(false)
      }
    }
    expect(ascended).toBeGreaterThan(20)
    expect(split).toBeGreaterThan(20)
    expect(hulls).toBeGreaterThan(10)
  }, 120_000)
})

type Book = Parameters<SightScene['sync']>[0]

function bookOf(pattern: number, ended: number[] = [], rev = 1): Book {
  const civs = new Map([[4, { id: 4, seatHost: 77, seatSlot: 2, stage: STAGE.starfaring, pattern, patternStart: 9e9 }]])
  const epitaphs = new Map(ended.map((id) => [id, { id, homeSys: 30 + (id % 2), slot: 1, ended: YEAR - 1e8 - id, stars: true, joined: -1 }]))
  return { civs, epitaphs, rev, worldYear: YEAR, sysOfHost: (h: number) => (h === 77 ? 30 : -1) } as unknown as Book
}

describe('the scene', () => {
  const hues = { hueOf: () => 3, changes: 0 }
  const none = new Map<number, unknown>()

  test('one kind in a system at most: the living before the lost, and nothing beside warships', () => {
    const scene = new SightScene(9, () => null)
    const many = Array.from({ length: 40 }, (_, k) => 10 + k)
    scene.sync(bookOf(PATTERN.golden, many), none, hues, 5, false)
    expect([...scene.sites].map(([sys, s]) => [sys, s.kind]).sort()).toEqual([[30, SIGHT.fleet], [31, SIGHT.derelict]])
    scene.sync(bookOf(PATTERN.golden, many), new Map([[30, 1], [31, 1]]), hues, 6, true)
    expect(scene.sites.size).toBe(0)
  })

  test('it is there at once after a load, and one gives way before another comes', () => {
    let odd: OddKey | null = null
    const scene = new SightScene(9, () => odd)
    const kind = (): number | undefined => scene.sites.get(30)?.kind
    scene.sync(bookOf(PATTERN.golden), none, hues, 5, false)
    expect(scene.sites.get(30)?.came).toBe(-Infinity)
    odd = 'ape'
    scene.sync(bookOf(PATTERN.golden, [], 2), none, hues, 10, false)
    expect([kind(), scene.sites.get(30)?.left]).toEqual([SIGHT.fleet, 10])
    scene.sync(bookOf(PATTERN.golden, [], 2), none, hues, 10 + EASE_S / 2, false)
    expect(scene.sites.get(30)?.left).toBe(10)
    scene.sync(bookOf(PATTERN.golden, [], 2), none, hues, 10 + EASE_S, false)
    expect([kind(), scene.sites.get(30)?.came]).toEqual([SIGHT.odd, 10 + EASE_S])
  })
})

describe('the odd hulls', () => {
  test('every famous people has its own, and no two are alike', () => {
    expect(Object.keys(ODD_HULLS).sort()).toEqual(Object.keys(NOD_TEXT).sort())
    const f = familyOf(9, 4, 2)
    const shapes = Object.values(ODD_HULLS).map((p) => {
      const pic = cutPieces(p, 40, 0, 1, SUNS, f)
      return [...pic.x].map((x, k) => x * 1000 + pic.y[k]).sort((a, b) => a - b)
    })
    expect(new Set(shapes.map((s) => s.join())).size).toBe(shapes.length)
    for (const s of shapes) {
      expect(s.length).toBeGreaterThan(200)
    }
  })

  test('each carries its people’s colour and lamps, and stays within its own length', () => {
    const f = familyOf(9, 4, 2)
    for (const pieces of Object.values(ODD_HULLS)) {
      const pic = cutPieces(pieces, 40, 0, 1, SUNS, f)
      expect([...pic.ink].some((ink) => tonesOf(ROLE.trim, f.metal, f.hue).includes(ink))).toBe(true)
      expect(pic.lamps.length).toBeGreaterThan(0)
      expect(pic.reach).toBeLessThan(26)
    }
  })

  test('a cold one has no light, no colour of its people and a few holes', () => {
    const whole = cutPieces(ODD_HULLS.warrior, 30, 3, 1, SUNS, familyOf(9, 4, 2))
    const cold = coldPicture(whole, 4, 30, 0.6)
    expect(cold.lamps).toHaveLength(0)
    expect(cold.ink.length).toBeLessThan(whole.ink.length)
    expect(cold.ink.length).toBeGreaterThan(whole.ink.length * 0.85)
    expect([...cold.ink].every((ink) => COLD.includes(ink) || RUSTS.includes(ink))).toBe(true)
    expect([...cold.ink].some((ink) => RUSTS.includes(ink))).toBe(true)
  })
})

describe('a name beside it', () => {
  const NAME = { w: 64, h: 14 }
  const at = { x: 266, y: 166 }
  /* The way from the world's middle to the name's, in CSS pixels, at each step of a round; with no sight, the plain one. */
  function names(s: SightSite | null, r: number): { x: number; y: number }[] {
    const tags = new SystemTags()
    const { period } = COURSES[s?.kind ?? 0]
    return Array.from({ length: 60 }, (_, k) => {
      if (s !== null) {
        clearSights()
        drawSight(new Framebuffer(533, 333), s, { seed: 9, sysId: 3, at: { ...at, r }, disc: -1, light: 1, zoom: 27000, alpha: 1, clock: (Math.abs(period) * k) / 60 }, true)
      }
      const discs = [{ ...at, r }, ...(s === null ? [] : sightDiscs())]
      const { names: [box] } = tags.place({ names: [{ text: 'Kepler b', ...at, r, size: 1 }], discs }, [], () => null as never, { name: () => NAME, banner: () => NAME }, [], 1600, 1000)
      expect(box).toBeDefined()
      return { x: box.x + NAME.w / 2 - at.x * ART_SCALE, y: box.y + NAME.h / 2 - at.y * ART_SCALE }
    })
  }

  test('stays as near its world as without it, at every size, and does not move on the whole round', () => {
    for (const s of [...KINDS, site({ ships: 3 })]) {
      for (const r of [8, 12, 24, 48, 90, 150]) {
        const [plain] = names(null, r)
        const seen = names(s, r)
        expect(new Set(seen.map((n) => `${n.x},${n.y}`)).size).toBe(1)
        expect(Math.hypot(seen[0].x, seen[0].y)).toBeLessThan(Math.hypot(plain.x, plain.y) * 1.25)
      }
    }
  })
})

describe('how it flies', () => {
  test('the same facts give the same picture, whatever was drawn before', () => {
    for (const s of KINDS) {
      const a = shot(s).fb.pixels
      shot(site(), { clock: 99 })
      forgetSights()
      expect(shot(s).fb.pixels).toEqual(a)
    }
  })

  test('no hull jumps, from before its world to behind it and round again', () => {
    for (const s of KINDS) {
      shot(s, { clock: 0 })
      let was = sightMarks().map(({ x, y }) => ({ x, y }))
      for (let f = 1; f <= 1700; f++) {
        shot(s, { clock: f / 4 }, 48)
        const now = sightMarks()
        expect(now).toHaveLength(s.ships)
        now.forEach((m, k) => {
          expect(Math.hypot(m.x - was[k].x, m.y - was[k].y)).toBeLessThan(3)
        })
        was = now.map(({ x, y }) => ({ x, y }))
      }
    }
  })

  test('all of it lies on the way its name goes clear of, and none of it on the world while it is beyond', () => {
    for (const s of KINDS) {
      for (let clock = 0; clock < 420; clock += 14) {
        const { fb } = shot(s, { clock })
        const way = sightDiscs()
        expect(way.every((d) => d.soft === true)).toBe(true)
        const far = sightMarks()[0].z <= 0
        for (let k = 0; k < fb.pixels.length; k++) {
          if (fb.pixels[k] !== 0) {
            const x = k % S
            const y = Math.floor(k / S)
            expect(way.some((d) => Math.hypot(x - d.x, y - d.y) < d.r + 3) && !(far && Math.hypot(x - S / 2, y - S / 2) < 46)).toBe(true)
          }
        }
      }
    }
  })

  test('it never shrinks on the way in, and a small world has none', () => {
    for (const s of KINDS) {
      let before = 0
      for (let zoom = 300, r = 4; zoom <= 27000; zoom *= 1.2, r *= 1.15) {
        shot(s, { zoom }, r)
        const len = sightMarks()[0]?.len ?? 0
        expect(len).toBeGreaterThanOrEqual(before)
        before = len
      }
      expect(before).toBeGreaterThan(8)
      expect(shot(s, { zoom: 300 }, 4).written).toBe(0)
    }
  })

  test('it comes and goes by degrees', () => {
    const len = (clock: number, p: Partial<SightSite>): number => {
      shot(site(p), { clock })
      return sightMarks()[0]?.len ?? 0
    }
    const whole = len(20, {})
    expect([len(20, { came: 20 }), len(20 + EASE_S, { came: 20 }), len(20 + EASE_S, { left: 20 })]).toEqual([0, whole, 0])
    expect(len(20 + EASE_S / 2, { came: 20 })).toBeCloseTo(whole / 2)
  })
})
