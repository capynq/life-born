import { describe, expect, test } from 'bun:test'
import { portraitLookOf } from '../src/app/portraitLook'
import { SwarmIndex } from '../src/app/civSwarms'
import { HueBook } from '../src/render/civHues'
import { ART_SCALE, BINARY } from '../src/config'
import { Camera, systemViewAlpha } from '../src/render/camera'
import { CloseRigs } from '../src/render/closeRigs'
import { buildSelfScene } from '../src/render/closeSelfBuild'
import { drawSelf } from '../src/render/closeSelfDraw'
import { SelfRigs } from '../src/render/closeSelfRigs'
import { pairFactsOf } from '../src/render/sunFacts'
import { platesHold } from '../src/app/selfFocus'
import type { SunIndex } from '../src/systems/pairStars'
import { selfTarget } from '../src/render/closeSelfSize'
import type { SelfFocus, SelfScene } from '../src/render/closeSelfTypes'
import { closeFrameZoom, closeMaxZoom, DEEP_MAX_PX, Z0 } from '../src/render/closeup'
import { Framebuffer } from '../src/render/framebuffer'
import { newPairNow, placeDiscs } from '../src/render/pairNow'
import { emptyPlaces } from '../src/systems/pairOrbit'
import { fillInk, routeInk } from '../src/render/civInk'
import { pickWithClose, type CloseHitScene, type PickHit } from '../src/render/pick'
import { LAYER_NEIGHBOUR } from '../src/render/lod'
import { drawPlates, type PlateSuns } from '../src/render/plateShell'
import { PLATE_TABLES } from '../src/render/plateTables'
import { holdsSwarm, platesBoundPx, swarmBasePx, swarmedDiscs, swarmRadiusPx } from '../src/render/swarmSize'
import { Flag, Kind } from '../src/sim/bodies'
import { regimeOf } from '../src/systems/binary'
import { pairDisplayOf, type PairDisplay } from '../src/systems/pairDisplay'

PLATE_TABLES.finish()

const W = 480
const H = 300
const PAIR = 1
const WD_STAR = 3

function starOf(regime: PairDisplay['regime']): number {
  let id = 1
  while (regimeOf(5, id) !== regime) {
    id++
  }
  return id
}

function pairOf(regime: PairDisplay['regime'], sep: number, code = PAIR, mA = 14, mB = 9): PairDisplay {
  const pair = pairDisplayOf(5, starOf(regime), code, mA, mB, sep)
  if (pair === null) {
    throw new Error('no pair')
  }
  return pair
}

function focusOf(over: Partial<SelfFocus>): SelfFocus {
  return { kind: 'star', id: 101, mass: 14, age: 10, giant: false, protostar: false, omega: 0.2, periodS: 30, pulsar: false, beam: 0, lambda: 0, jet: false, wind: false, axis: 0, disc: null, rogue: null, ...over }
}

function sceneAt(focus: SelfFocus, zoom: number, time = 3): ReturnType<typeof buildSelfScene> {
  return buildSelfScene({ focus, starId: focus.id, zoom, viewW: W, viewH: H, shiftX: 0, shiftY: 0, realTime: 1, time, rigs: new SelfRigs(), globes: new CloseRigs(), viewLon: 0 })
}

function selfOf(focus: SelfFocus, zoom: number, time = 3): SelfScene {
  const { self } = sceneAt(focus, zoom, time)
  if (self === undefined) {
    throw new Error('no self scene')
  }
  return self
}

/* A star of a swarmed pair as the close-up has it, A unless told. */
function starOfPair(pair: PairDisplay, giant = false, sun: SunIndex = 0): SelfFocus {
  const facts = pairFactsOf(pair, sun, { id: 101, age: 10, life: 0.5, giant, rot: 0, rotAge: 0 }, true)
  const star = facts.suns[sun]
  return focusOf({ kind: star.dwarf ? 'whiteDwarf' : 'star', mass: star.mass, giant: star.giant, pair: facts, ...(platesHold(facts) ? { swarm: { pair } } : {}) })
}

const SEPS = [BINARY.separation.close.min, 0.04, 0.06, BINARY.separation.close.max]
const pairs = SEPS.flatMap((sep) => [pairOf('close', sep), pairOf('close', sep, PAIR, 12, 12), pairOf('close', sep, WD_STAR, 4, 12)])

describe('a swarmed close pair', () => {
  test('its plates fit the view at the frame stop and end at DEEP_MAX_PX, both suns inside them at every zoom', () => {
    for (const pair of pairs) {
      const focus = starOfPair(pair)
      const target = selfTarget(focus)
      const frame = closeFrameZoom(target, W, H)
      const deep = closeMaxZoom(target, W, H)
      expect(deep).toBeGreaterThan(frame)
      for (const zoom of [Z0 * 1.001, Z0 * 3, frame, deep]) {
        const s = selfOf(focus, zoom)
        const plates = s.plates ?? 0
        const { suns, heart } = s
        expect(suns).toBeDefined()
        if (suns !== undefined && heart !== undefined) {
          expect(Math.hypot(suns.at.ax - heart.x, suns.at.ay - heart.y) + suns.r[0]).toBeLessThan(plates)
          expect(Math.hypot(suns.at.bx - heart.x, suns.at.by - heart.y) + suns.r[1]).toBeLessThan(plates)
        }
      }
      const framed = selfOf(focus, frame).plates ?? 0
      expect(2 * framed).toBeLessThan(0.95 * H)
      expect(framed).toBeGreaterThan(0.35 * H)
      expect(selfOf(focus, deep).plates).toBeLessThanOrEqual(DEEP_MAX_PX + 1e-6)
    }
  })

  test('nothing steps where the close-up takes over from the system view', () => {
    for (const pair of pairs) {
      const dwarf = pair.stage === 'wdStar'
      const system = { radius: 0.4, base: swarmBasePx(Kind.Star, Flag.Giant, pair), spec: null, pair }
      const s = selfOf(starOfPair(pair, true), Z0 * 1.0001)
      expect(s.plates).toBeCloseTo(swarmRadiusPx(system, Z0, 1), 1)
      expect(s.r).toBeCloseTo(dwarf ? 1 : 5, 2)
      const own = placeDiscs(newPairNow(1, pair, 3, true), Z0, swarmedDiscs(pair, Z0, Infinity, true), { a: 0, b: 0 }, emptyPlaces())
      const heart = s.heart ?? { x: 0, y: 0 }
      const at = { ax: heart.x + own.ax * Z0, ay: heart.y + own.ay * Z0, bx: heart.x + own.bx * Z0, by: heart.y + own.by * Z0 }
      expect(Math.hypot((s.suns?.at.ax ?? 0) - at.ax, (s.suns?.at.ay ?? 0) - at.ay)).toBeLessThan(0.1)
      expect(Math.hypot((s.suns?.at.bx ?? 0) - at.bx, (s.suns?.at.by ?? 0) - at.by)).toBeLessThan(0.1)
      expect(s.suns?.r[1]).toBeCloseTo(swarmedDiscs(pair, Z0, Infinity, true).b, 2)
    }
  })

  test('a 2% zoom step never moves the rim by more than 8% and a pixel', () => {
    for (const pair of pairs) {
      const star = { radius: 0.4, base: swarmBasePx(Kind.Star, 0, pair), spec: null, pair }
      let before = swarmRadiusPx(star, Z0 / 4, 1)
      for (let zoom = Z0 / 4; zoom < 40 * Z0; zoom *= 1.02) {
        const now = swarmRadiusPx(star, zoom, 1)
        expect(Math.abs(now - before)).toBeLessThan(1 + 0.08 * before)
        before = now
      }
    }
  })
})

describe('the bound the screen test uses', () => {
  test('holds every star, giant, white dwarf and close pair at every zoom', () => {
    const stars = [...pairs.map((pair) => ({ base: swarmBasePx(Kind.Star, 0, pair), pair })), ...[1, 5, 10].map((base) => ({ base, pair: null }))]
    for (const { base, pair } of stars) {
      for (let zoom = 1; zoom < 40 * Z0; zoom *= 1.3) {
        expect(swarmRadiusPx({ radius: 1.2, base, spec: null, pair }, zoom, systemViewAlpha(zoom * ART_SCALE))).toBeLessThanOrEqual(platesBoundPx(zoom))
      }
    }
  })
})

describe('a companion further out', () => {
  test('stands clear of the plates, whichever of the two the view is on', () => {
    for (const regime of ['mid', 'wide'] as const) {
      const pair = pairOf(regime, BINARY.separation[regime].min)
      for (const sun of [0, 1] as const) {
        const focus = starOfPair(pair, false, sun)
        const target = selfTarget(focus)
        for (const zoom of [Z0 * 1.001, closeFrameZoom(target, W, H), closeMaxZoom(target, W, H)]) {
          const { suns, heart, plates } = selfOf(focus, zoom)
          expect(plates ?? 0).toBeGreaterThan(0)
          expect(Math.hypot((suns?.at.ax ?? 0) - (heart?.x ?? 0), (suns?.at.ay ?? 0) - (heart?.y ?? 0))).toBeLessThan(1e-6)
          expect(Math.hypot((suns?.at.bx ?? 0) - (heart?.x ?? 0), (suns?.at.by ?? 0) - (heart?.y ?? 0)) - (suns?.r[1] ?? 0)).toBeGreaterThan(plates ?? 0)
        }
      }
    }
  })
})

const SWARM = { swarm: 1, hue: 2, seed: 101, spin: 0, tone: 0 }
const INKS = [routeInk(2), fillInk(2)]

function plated(fb: Framebuffer): number {
  return fb.pixels.reduce((n, p) => n + (INKS.includes(p) ? 1 : 0), 0)
}

describe('every body that can hold a swarm keeps it close up', () => {
  test('a star, a giant, a white dwarf and a pair whose primary has died', () => {
    const kinds: Partial<SelfFocus>[] = [{}, { giant: true }, { kind: 'whiteDwarf', mass: 4 }, starOfPair(pairOf('close', 0.06, WD_STAR, 4, 12)), starOfPair(pairOf('wide', 0, WD_STAR, 4, 12))]
    for (const over of kinds) {
      const focus = focusOf({ swarm: { pair: null }, ...over })
      const target = selfTarget(focus)
      for (const zoom of [closeFrameZoom(target, W, H), closeMaxZoom(target, W, H)]) {
        const s = selfOf(focus, zoom)
        const fb = new Framebuffer(W, H)
        drawSelf(fb, s, null, SWARM)
        expect(plated(fb)).toBeGreaterThan(5000)
      }
      const framed = selfOf(focus, closeFrameZoom(target, W, H)).plates ?? 0
      expect(framed).toBeGreaterThan(0.35 * H)
      expect(framed).toBeLessThan(0.475 * H)
    }
  })

  test('an unswarmed white dwarf keeps its frame', () => {
    expect(selfTarget(focusOf({ kind: 'whiteDwarf' }))).toEqual({ basePx: 1, ringOuter: 0, fixedPx: 80, deepPx: 160 })
  })

  test('only stars and white dwarfs hold one, as in the sim: nothing else is given plates on its card', () => {
    expect([Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole].map(holdsSwarm)).toEqual([true, true, false, false])
    const swarms = new SwarmIndex()
    swarms.read(new Float64Array([10, 101, 0.6, 4, 0]))
    const civs = { swarms, hues: new HueBook() }
    const cardOf = (kind: number): boolean => portraitLookOf(5, { id: [101], kind: [kind], flags: [0], mass: [12], age: [5], feed: [0], life: [0.5], rot: [0], rotAge: [0], sysId: [101], sysForming: [0] } as never, 0, civs).swarm !== undefined
    expect([Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar].map(cardOf)).toEqual([true, true, false])
  })
})

describe('a click on the plates close up', () => {
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = 4434
  const view = { count: 1, kind: [Kind.Star], x: [0], y: [0], radius: [0.4], id: [101], flags: [0], plates: new Map() }
  const at = (dx: number, close: Partial<CloseHitScene>): PickHit | null => pickWithClose(view as never, camera, W / 2 + dx, H / 2, 0, 5, false, { starId: 101, planetIndex: null, actors: [], ...close })
  const star: PickHit = { kind: 'body', index: 0 }

  test('is a click on the star, and a neighbour world in front of them still wins', () => {
    const self = { cx: W / 2, cy: H / 2, r: 55, plates: 126 }
    expect(at(100, { self: { ...self, plates: undefined } })).toBeNull()
    expect(at(30, { self })).toEqual(star)
    expect(at(100, { self })).toEqual(star)
    expect(at(140, { self })).toBeNull()
    const world = { layer: LAYER_NEIGHBOUR, sx: W / 2 + 100, sy: H / 2, r: 6, planetIndex: 2, moonIndex: null }
    expect(at(100, { self, actors: [world] })).toMatchObject({ kind: 'planet', planetIndex: 2 })
  })

  test('from a world\'s close-up the plates round the real star are its own, and a world over them wins (LB-136)', () => {
    const far = new Camera()
    far.setView(W, H)
    far.zoom = 10
    const planet = { layer: 2, sx: W / 2 - 200, sy: H / 2, r: 50, planetIndex: 1, moonIndex: null }
    const plated = { ...view, plates: new Map([[101, { x: 0, y: 0, r: 0, px: 126 }]]) }
    const over = (seen: typeof view, dx: number, actors: CloseHitScene['actors']): PickHit | null => pickWithClose(seen as never, far, W / 2 + dx, H / 2, 0, 5, false, { starId: 101, planetIndex: 1, actors })
    expect(over(view, 100, [planet])).toBeNull()
    expect(over(plated, 100, [planet])).toEqual(star)
    expect(over(plated, 100, [{ ...planet, sx: W / 2 + 100 }])).toMatchObject({ kind: 'planet', planetIndex: 1 })
  })
})

describe('the light of a close pair inside its plates', () => {
  const R = 60
  const look = { swarm: 0.6, hue: 2, seed: 101, spin: 3, tone: 0.6 }

  function platesOf(pair: PlateSuns | null): { drawn: number; pixels: Uint8Array } {
    const fb = new Framebuffer(W, H)
    const drawn = drawPlates(fb, W / 2, H / 2, R, 14, look, 1, () => {}, pair)
    return { drawn, pixels: fb.pixels.slice() }
  }

  const lone = platesOf(null)
  const PAIRS: [string, PlateSuns][] = [
    ['side by side', { ax: -20, ay: 3, bx: 24, by: -3, r: 14 }],
    ['the second on the left', { ax: 20, ay: 3, bx: -24, by: -3, r: 14 }],
    ['one above the other', { ax: 0, ay: -20, bx: 0, by: 24, r: 14 }],
    ['one below the other', { ax: 0, ay: 20, bx: 0, by: -24, r: 14 }],
    ['a small one far off', { ax: 5, ay: 0, bx: 200, by: 0, r: 2 }],
  ]

  test.each(PAIRS)('%s: every pixel of the plates is drawn, and a lone star after it is lit as before', (_, pair) => {
    const lit = platesOf(pair)
    expect(lit.drawn).toBe(lone.drawn)
    expect(lit.pixels).not.toEqual(lone.pixels)
    expect(platesOf(null)).toEqual(lone)
  })

  test('the order of the two suns does not change the light', () => {
    for (const [, { ax, ay, bx, by }] of PAIRS.slice(0, 4)) {
      expect(platesOf({ ax, ay, bx, by, r: 14 })).toEqual(platesOf({ ax: bx, ay: by, bx: ax, by: ay, r: 14 }))
    }
  })

  test('two suns in one place light the plates as one does', () => {
    expect(platesOf({ ax: 0, ay: 0, bx: 0, by: 0, r: 14 })).toEqual(lone)
  })
})
