import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { PairCard } from '../src/app/pairCard'
import { PAIR_WORDS } from '../src/app/pairCard.constants'
import { RareCensus } from '../src/app/rare/rareCensus'
import { RARE_KINDS } from '../src/app/rare/rareKinds'
import { rareLookOf } from '../src/app/rare/rareLooks'
import { BINARY } from '../src/config'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { drawPairStars } from '../src/render/pairDraw'
import { newPairMotion, pairShapeAt, stepPairMotion } from '../src/render/pairMotion'
import type { PairNow } from '../src/render/pairNow'
import { sunsParted } from '../src/render/pairPlace'
import { NO_MARKS, starMarks } from '../src/render/rare/markBook'
import { COMPANION_SALT } from '../src/render/pairs'
import { JOIN_S, REST_TURN } from '../src/render/touching.constants'
import { sharedTempK, touchLookOf } from '../src/render/touchingLook'
import { TouchProfile } from '../src/render/touchingProfile'
import { neckSkin } from '../src/render/touchingRuns'
import { areOne, areTouching, emptyTouchBody, touchBodyInto, type TouchBody } from '../src/render/touchingShape'
import { systemOfStar } from '../src/systems'
import { pairPeriod, type PairDisplay } from '../src/systems/pairDisplay'
import { emptyPlaces } from '../src/systems/pairOrbit'
import { starTempK } from '../src/systems/spin'
import { starFacts } from '../src/ui/cardFacts'
import { cardLines } from '../src/ui/describe'
import { RARE_KIND_WORDS, type RareKind } from '../src/ui/rareKinds.constants'
import { renderStar } from '../src/ui/starPortrait'
import { Kind } from '../src/sim/bodies'
import type { FrameData } from '../src/worker/protocol'
import { SEED } from './helpers/pairCardScene'
import { apart, cardOf, H, inkOf, MA, mapPicture, MB, pair, run, SKINS_IN, touchingFrame, W, WALL } from './helpers/touchingScene'

const TAU = 2 * Math.PI

/* The body as it is drawn once its skins are made, `way` its turn: 0 side on, a quarter turn end on. */
function drawn(p: PairDisplay, way: number): { fb: Framebuffer; wide: number } {
  const picture = mapPicture(p, { way })
  const fb = new Framebuffer(W, H)
  for (let k = 0; k < SKINS_IN; k++) {
    fb.clear(C.void)
    drawPairStars(fb, picture)
  }
  let [from, to] = [W, 0]
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (fb.get(x, y) !== C.void) {
        from = Math.min(from, x)
        to = Math.max(to, x)
      }
    }
  }
  return { fb, wide: to - from + 1 }
}

beforeEach(() => starMarks.clear())
afterEach(() => starMarks.clear())

describe('which pairs share a skin', () => {
  test('two living stars that the contact rule brought together, in their cloud of gas too', () => {
    expect(areTouching(pair())).toBe(true)
    expect(areTouching(pair(0.139, { stage: 'commonEnvelope' }))).toBe(true)
  })

  test('no pair at the distance a birth can have, no heavy pair in a cloud, none with a dead star', () => {
    expect(areTouching(apart())).toBe(false)
    /* As the frame holds the least distance of a birth, in 32 bits: the great radii of such a pair reach further. */
    expect(areTouching(pair(0, { mA: 120, mB: 120, sep: Math.fround(BINARY.separation.close.min), stage: 'commonEnvelope' }))).toBe(false)
    for (const stage of ['accreting', 'wdStar'] as const) {
      expect(areTouching(pair(0.139, { stage }))).toBe(false)
    }
  })

  test('their one heat lies between the two, nearer the larger, and both wear one skin', () => {
    const heat = sharedTempK(pair())
    expect(heat).toBeGreaterThan((starTempK(MA) + starTempK(MB)) / 2)
    expect(heat).toBeLessThan(starTempK(MA))
    expect(sharedTempK({ mA: MA, mB: MA })).toBeCloseTo(starTempK(MA), 6)
    const look = touchLookOf(pair(), 7, false)
    expect(look.seeds[0]).not.toBe(look.seeds[1])
    expect(look.spots).toBeGreaterThan(0)
  })
})

describe('the way from two stars to one body', () => {
  test('is soft both ways, and the two are pointed at as one from half way', () => {
    const m = newPairMotion(apart(), 0, true)
    expect(m.joined).toBe(0)
    let last = 0
    let most = 0
    const joining = pair()
    for (let s = 0; s < JOIN_S * 1.2; s += WALL) {
      stepPairMotion(m, joining, { t: m.t + WALL, wall: WALL, open: 1 })
      most = Math.max(most, m.joined - last)
      expect(m.joined).toBeGreaterThanOrEqual(last)
      last = m.joined
    }
    expect(m.joined).toBe(1)
    expect(most).toBeLessThan(0.01)
    run(m, apart(), JOIN_S / 4, 1)
    expect(m.joined).toBeLessThan(1)
    expect(m.joined).toBeGreaterThan(0.5)
    run(m, apart(), JOIN_S, 1)
    expect(m.joined).toBe(0)
  })

  test('stands while the clock does', () => {
    const m = newPairMotion(apart(), 0, true)
    run(m, pair(), JOIN_S / 2, 1)
    const { joined, mean } = m
    expect(joined).toBeGreaterThan(0)
    expect(joined).toBeLessThan(1)
    run(m, pair(), 2, 0)
    expect([m.joined, m.mean]).toEqual([joined, mean])
  })

  test('is no way at all under reduced motion, nor for a pair met as one', () => {
    const m = newPairMotion(apart(), 0, true)
    stepPairMotion(m, pair(), { t: WALL, wall: WALL, open: 1, still: true })
    expect(m.joined).toBe(1)
    expect(newPairMotion(pair(), 0, true).joined).toBe(1)
  })

  test('sinks the two as deep as the sim has them, whatever the zoom', () => {
    const reach = { a: 20, b: 14 }
    for (const depth of [0.05, 0.15, 0.3]) {
      const m = newPairMotion(pair(depth), 0, true)
      for (const ppw of [40, 90, 900]) {
        expect((pairShapeAt(m, ppw, reach).a * ppw) / (reach.a + reach.b)).toBeCloseTo(1 - depth, 5)
      }
    }
  })
})

describe('its turn', () => {
  test('follows the orbit at an easy clock and stands near side on at one too fast to follow', () => {
    const p = pair()
    const m = newPairMotion(p, 0, true)
    run(m, p, 3, pairPeriod(p) * 0.2)
    expect(m.run).toBe(1)
    expect(m.lag).toBe(0)
    run(m, p, 12, pairPeriod(p) * 3)
    expect(m.run).toBe(0)
    const off = m.mean + p.omega - REST_TURN
    expect(Math.abs(off - Math.PI * Math.round(off / Math.PI))).toBeLessThan(0.01)
    const { mean } = m
    run(m, p, 1, pairPeriod(p) * 3)
    expect(Math.abs((((m.mean - mean) % TAU) + TAU + 1) % TAU - 1)).toBeLessThan(0.01)
  })

  test('shows it long from the side and short from the end', () => {
    const [side, end] = [drawn(pair(), 0).wide, drawn(pair(), TAU / 4).wide]
    expect(side).toBeGreaterThan(1.4 * end)
  })
})

describe('the neck', () => {
  const sideOn = (depth: number): TouchBody => {
    const d = (1 - depth) * 54
    return touchBodyInto(emptyTouchBody(), { ax: -d / 2, ay: 0, bx: d / 2, by: 0, ra: 30, rb: 24, shareA: 0.5, depth, joined: 1, viewLon: 0 })
  }

  test('is thicker the deeper they sit, and thinner than either star', () => {
    const waist = (depth: number): { neck: number; stars: number } => {
      const { fb } = drawn(pair(depth), 0)
      const tall = (x: number): number => Array.from({ length: H }, (_, y) => (fb.get(x, y) === C.void ? 0 : 1) as number).reduce((sum, n) => sum + n)
      const columns = Array.from({ length: W }, (_, x) => tall(x))
      const [a, b] = [W / 2 - 14, W / 2 + 22]
      return { neck: Math.min(...columns.slice(a, b)), stars: Math.min(Math.max(...columns.slice(0, a)), Math.max(...columns.slice(b))) }
    }
    const [thin, thick] = [waist(0.03), waist(0.3)]
    expect(thin.neck).toBeGreaterThan(12)
    expect(thick.neck).toBeGreaterThan(thin.neck + 4)
    for (const { neck, stars } of [thin, thick]) {
      expect(neck).toBeLessThan(stars)
    }
    expect(sideOn(0.3).neck).toBeGreaterThan(sideOn(0.03).neck)
  })

  test('its skin is found at every turn, also where the eye only grazes it', () => {
    const profile = new TouchProfile()
    const body = emptyTouchBody()
    const [ra, rb] = [118, 92]
    for (const depth of [0.075, 0.3]) {
      let seen = 0
      let worst = 0
      for (let k = 0; k < 24; k++) {
        const way = (k / 24) * TAU
        const d = ((1 - depth) * (ra + rb)) / 2
        touchBodyInto(body, { ax: -Math.cos(way) * d, ay: -Math.sin(way) * d * 0.3, bx: Math.cos(way) * d, by: Math.sin(way) * d * 0.3, ra, rb, shareA: 0.5, depth, joined: 1, viewLon: 0 })
        profile.prepare(body)
        for (let py = -200; py < 200; py += 3) {
          for (let px = -200; px < 200; px += 3) {
            const [x, y] = [px - body.ax, py - body.ay]
            const [a, b] = [ra * ra - x * x - y * y, rb * rb - (px - body.bx) ** 2 - (py - body.by) ** 2]
            const inside = Math.max(a > 0 ? Math.sqrt(a) : -Infinity, b > 0 ? body.bz - body.az + Math.sqrt(b) : -Infinity)
            const level = x * body.ux + y * body.uy
            const s = level + inside * body.uz
            if (inside === -Infinity || s <= profile.pureA || s >= profile.pureB) {
              continue
            }
            const z = neckSkin({ body, profile }, x, y, inside, inside)
            const far = Math.sqrt(profile.far[profile.at(level + z * body.uz)])
            worst = Math.max(worst, Math.abs(Math.hypot(x, y, z) - far))
            seen++
          }
        }
      }
      expect(seen).toBeGreaterThan(1000)
      expect(worst).toBeLessThan(4)
    }
  })
})

describe('one body, one mark', () => {
  test('the whole is the pair once joined; two stars apart are each their own', () => {
    const view = { radius: Float64Array.of(1) }
    const nowOf = (joined: number): PairNow => ({ discs: { a: 20, b: 14, giant: false }, motion: { ...newPairMotion(pair(), 0, true), joined }, places: { ...emptyPlaces(), sep: 1 } }) as unknown as PairNow
    expect(sunsParted(nowOf(0), view, 0, 90)).toBe(true)
    expect(sunsParted(nowOf(1), view, 0, 90)).toBe(false)
    expect([areOne(0.49), areOne(0.5)]).toEqual([false, true])
  })
})

describe('its card', () => {
  const factsOf = (card: PairCard) => starFacts(card.whole(cardLines(Kind.Star, MA + MB, 0, 100, 0.4, undefined, { pair: card.pair }), false), false, undefined)

  test('names the kind, says what it is in one line and gives the orbit in hours', () => {
    const card = cardOf(pair())
    const lines = card.whole(cardLines(Kind.Star, MA + MB, 0, 100, 0.4, undefined, { pair: card.pair }), false)
    expect(lines.kind).toBe('Touching stars')
    const facts = factsOf(card)
    expect(facts.story).toEqual([PAIR_WORDS.touching])
    expect(facts.chips.find(({ label }) => label === 'Orbit')?.text).toMatch(/hours|minutes/)
    expect(factsOf(cardOf(pair(0.139, { stage: 'commonEnvelope' }), 'commonEnvelope')).story).toEqual([PAIR_WORDS.envelope])
  })

  test('the picture and the first key are the one body, and each star keeps its own key in the heat of both', () => {
    const { whole, suns } = cardOf(pair()).keys(null)
    expect(whole?.pair?.touch).toBeDefined()
    expect(suns).toHaveLength(2)
    expect(suns.map(({ look }) => look.face?.surface.kind)).toEqual([whole?.pair?.touch?.look.kind, whole?.pair?.touch?.look.kind])
    expect(suns.every(({ look }) => look.face?.shared === true)).toBe(true)
    expect(cardOf(pair()).sun(1).look.pair?.touch).toBeDefined()
  })

  test('the picture turns with the orbit', () => {
    const paint = (mean: number): string => {
      const look = cardOf(pair()).look
      const px = new Uint8ClampedArray(48 * 48 * 4)
      renderStar({ ...look, pair: { ...look.pair!, turn: { ...look.pair!.turn!, mean } } }, px, 48)
      return Bun.hash(px).toString()
    }
    expect(paint(0)).toBe(paint(0))
    expect(paint(0)).not.toBe(paint(1.2))
  })
})

describe('among the rare things', () => {
  test('is found once, as the pair it is, and neither half as anything else', () => {
    const census = new RareCensus(SEED, () => [])
    const frame = touchingFrame()
    starMarks.aim(new Map([frame.id[0], frame.id[0] ^ COMPANION_SALT].map((id) => [id, { ...NO_MARKS, dust: 1 }])))
    starMarks.step(0)
    expect(census.step({ ...frame, count: 1 } as FrameData, Infinity, () => 0)).toBe(true)
    const found = census.lists.get('touching') ?? []
    expect(found.map(({ id, sun }) => [id, sun])).toEqual([[frame.id[0], null]])
    expect(['twoSuns', 'dusted'].flatMap((kind) => census.lists.get(kind as RareKind) ?? [])).toEqual([])
    expect(RARE_KINDS.filter(({ kind }) => kind === 'touching')).toHaveLength(1)
    expect(RARE_KIND_WORDS.touching.first).toStartWith('First touching stars')
  })

  test('a small picture keeps the one body', () => {
    const frame = touchingFrame()
    const { star } = rareLookOf(SEED, frame, {} as never, 'touching', { id: frame.id[0], planet: null, sun: null, x: 0, y: 0 }, 0)!
    const { touch } = cardOf(pair()).look.pair!
    expect(star?.pair?.touch).toEqual(touch)
    const planet = Array.from({ length: 50 }, (_, id) => systemOfStar(SEED, id).planets[0]).find((world) => world !== undefined)
    const lookup = { slotAt: () => ({ state: 'present', planet }), worldStateOf: () => ({ cls: 'barren', tempK: 300 }), hostLookOf: () => undefined }
    expect(rareLookOf(SEED, frame, lookup as never, 'trojans', { id: frame.id[0], planet: 0, sun: null, x: 0, y: 0 }, 0)?.star?.pair?.touch).toEqual(touch)
  })
})

test('a body is drawn alike each time, and its ink covers both stars', () => {
  const [one, two] = [drawn(pair(), 0.4).fb, drawn(pair(), 0.4).fb]
  expect(two.pixels).toEqual(one.pixels)
  expect(inkOf(one)).toBeGreaterThan(Math.PI * 30 * 30)
})
