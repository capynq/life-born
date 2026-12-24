import { afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { CardPhase, type CardPhaseDeps } from '../src/app/phases/cardPhase'
import { pairStarCard } from '../src/app/pairStarCard'
import { TickContext } from '../src/app/tickContext'
import { CloseStar } from '../src/render/closeStar'
import { flatLookOf, starSurfaceLook } from '../src/render/closeStarLook'
import { drawSun, type Sun } from '../src/render/closeSun'
import { Z0 } from '../src/render/closeup'
import { Framebuffer } from '../src/render/framebuffer'
import { drawGiantBall } from '../src/render/giantBall'
import { drawMapStar } from '../src/render/mapStar'
import { COMPANION_SALT } from '../src/render/pairs'
import { NO_MARKS, starMarks, type StarMarks } from '../src/render/rare/markBook'
import { drawMark, keptMarks, restMarkLayer } from '../src/render/rare/markLayer'
import { stepNoiseSheet } from '../src/render/rare/noiseSheet'
import { MARK_LAYER } from '../src/render/rare/rare.constants'
import { SOOT_BRUSH } from '../src/render/rare/sootShells'
import { marksReach } from '../src/render/rare/starMarks'
import { starDiscs } from '../src/render/starDisc'
import { drawStar } from '../src/render/stars'
import { Flag, Kind } from '../src/sim/bodies'
import { PAIR_STAGE_CODE, regimeOf } from '../src/systems/binary'
import { pairAt } from '../src/systems/pairDisplay'
import { GAME_MASS_PER_SUN as SUN } from '../src/systems/star'
import type { FrameData } from '../src/worker/protocol'

const [W, H] = [240, 180]
const SEED = 1
const FLAT_ID = Array.from({ length: 500 }, (_, k) => k + 1).find((id) => Math.abs(flatLookOf(id, 4 * SUN, 0.5).lean ?? 1) < 0.1)!
const ID = Array.from({ length: 500 }, (_, k) => 70 + k).find((id) => regimeOf(SEED, id) === 'close')!
/* Close enough that what a star wears is there in full. */
const NEAR = 2 * Z0

beforeAll(() => {
  stepNoiseSheet(Infinity)
})
afterEach(() => starMarks.clear())

const wear = (id: number, marks: Partial<StarMarks>): void => {
  starMarks.clear()
  starMarks.aim(new Map([[id, { ...NO_MARKS, ...marks }]]))
}

function frameOf(over: { mass?: number; giant?: boolean; pair?: [number, number]; stage?: number } = {}): FrameData {
  const col = (v: number): number[] => [v]
  return {
    count: 1, time: 500, epochTime: 0, radius: col(0.01), x: col(0), y: col(0), vx: col(0), vy: col(0), id: [ID], sysId: [0], kind: [Kind.Star], progenitor: col(0), feed: col(0), holeJet: col(0), sysBarren: col(0), sysMask: col(0), flags: [over.giant ? Flag.Giant : 0],
    mass: [over.mass ?? 4 * SUN], age: col(200), life: [over.giant ? 0.97 : 0.4], z: col(0.02), rot: col(0), rotAge: col(0),
    pairStage: [over.pair === undefined ? 0 : over.stage ?? PAIR_STAGE_CODE.pair], pairMassA: [over.pair?.[0] ?? 0], pairMassB: [over.pair?.[1] ?? 0], pairSep: [over.pair === undefined ? 0 : 0.05],
  } as unknown as FrameData
}

function onMap(frame: FrameData, zoom: number, sx = W / 2, sy = H / 2): Framebuffer {
  const fb = new Framebuffer(W, H)
  drawMapStar(fb, frame as never, 0, { seed: SEED, id: ID, sx, sy, zoom, pair: pairAt(SEED, frame, 0, ID), dim: 1, haloDim: 1, lift: 0, realTime: 3, systemTime: 0, systemAlpha: 0 })
  return fb
}

const changed = (a: Framebuffer, b: Framebuffer): number => a.pixels.reduce((n, p, i) => n + (p === b.pixels[i] ? 0 : 1), 0)
/* The light above a star, where none of its dust lies. */
const lightAbove = (fb: Framebuffer): number => {
  const top = Math.min(...[...fb.pixels.keys()].filter((i) => fb.pixels[i] !== 0).map((i) => Math.floor(i / W)))
  return fb.emissive.slice((top - 6) * W * 3, (top - 1) * W * 3).reduce((n, v) => n + v, 0)
}
const EACH: Partial<StarMarks>[] = [{ disc: 1, oblate: 0.4 }, { soot: 1 }, { bow: 1, bowX: 1 }, { dust: 1 }]

describe('what a star wears is drawn wherever the star is', () => {
  test('on the map, on a star alone, on a giant alone and on the giant of a pair', () => {
    for (const frame of [frameOf(), frameOf({ giant: true }), frameOf({ giant: true, mass: 6 * SUN, pair: [4 * SUN, 2 * SUN] })]) {
      starMarks.clear()
      const plain = onMap(frame, NEAR)
      for (const marks of EACH.filter((m) => m.soot === undefined || frame.flags[0] === Flag.Giant)) {
        wear(ID, marks)
        expect([Object.keys(marks)[0], changed(onMap(frame, NEAR), plain)]).toSatisfy(([, n]) => Number(n) > 8)
      }
    }
  })

  test('dust takes glow from a giant as from any other star', () => {
    for (const giant of [false, true]) {
      const plain = lightAbove(onMap(frameOf({ giant }), NEAR))
      wear(ID, { dust: 1 })
      const share = lightAbove(onMap(frameOf({ giant }), NEAR)) / plain
      expect(share).toBeLessThan(0.99)
      expect(share).toBeGreaterThan(0.75)
      starMarks.clear()
    }
  })

  test('on the second star of a pair, by its own id', () => {
    const frame = frameOf({ mass: 6 * SUN, pair: [4 * SUN, 2 * SUN] })
    const plain = onMap(frame, NEAR)
    wear(ID ^ COMPANION_SALT, { bow: 1, bowX: 1 })
    expect(changed(onMap(frame, NEAR), plain)).toBeGreaterThan(8)
  })

  test('in the close-up', () => {
    for (const giant of [false, true]) {
      const sun: Sun = { id: ID, mass: 4 * SUN, age: 200, giant, dwarf: false, omega: 0, x: W / 2, y: H / 2, r: 24, base: 8 }
      const paint = (): Framebuffer => {
        const star = new CloseStar()
        for (let k = 0; k < 400; k++) {
          star.step(starSurfaceLook({ ...sun, carbon: false }))
        }
        const fb = new Framebuffer(W, H)
        drawSun(fb, star, sun, 0, 3, 1)
        return fb
      }
      starMarks.clear()
      const plain = paint()
      for (const marks of EACH.filter((m) => m.soot === undefined)) {
        wear(ID, marks)
        expect(changed(paint(), plain)).toBeGreaterThan(8)
      }
    }
  })

  test('until all of it is past the edge of the screen', () => {
    wear(ID, { soot: 1 })
    const frame = frameOf({ giant: true })
    const zoom = Z0
    const reach = marksReach(starMarks.of(ID)!) * starDiscs(frame as never, 0, zoom, SEED, null).a
    expect(reach).toBeGreaterThan(60)
    expect(changed(onMap(frame, zoom, -reach * 0.7), new Framebuffer(W, H))).toBeGreaterThan(8)
    expect(changed(onMap(frame, zoom, -reach * 1.5), new Framebuffer(W, H))).toBe(0)
  })
})

describe('a mark that comes in changes its star little by little', () => {
  const steps = Array.from({ length: 41 }, (_, k) => k / 40)

  test('a star grows flat, from its plain picture', () => {
    const at = (disc: number | null): Framebuffer => {
      const fb = new Framebuffer(W, H)
      const marks = disc === null ? undefined : { ...NO_MARKS, disc, oblate: 0.5 }
      drawStar(fb, W / 2, H / 2, 9.5, 4 * SUN, 3, ID, 1, 4 * SUN, 1, 1, 0, 1, { gathered: 1, rays: 1, spotted: 0, marks })
      return fb
    }
    const disc = Math.PI * 9.5 ** 2
    expect(changed(at(0), at(null))).toBe(0)
    expect(changed(at(1), at(null))).toBeGreaterThan(disc / 8)
    steps.slice(1).forEach((s, k) => expect(changed(at(s), at(steps[k]))).toBeLessThan(disc / 4))
  })

  test('a flat star is as flat past its largest kept picture as before it', () => {
    const box = (r: number): [number, number] => {
      const fb = new Framebuffer(W, H)
      const bare = new Framebuffer(W, H)
      const marks = { ...NO_MARKS, disc: 1, oblate: 0.5 }
      drawStar(fb, W / 2, H / 2, r, 4 * SUN, 3, FLAT_ID, 1, 0, 1, 0, 0, 1, { gathered: 1, rays: 1, spotted: 0, marks })
      const lit = Array.from(fb.pixels, (ink, k) => (ink === bare.pixels[k] ? -1 : k)).filter((k) => k >= 0)
      const span = (of: (k: number) => number): number => Math.max(...lit.map(of)) - Math.min(...lit.map(of)) + 1
      return [span((k) => k % W), span((k) => Math.floor(k / W))]
    }
    const [before, after] = [box(13.4), box(13.6)]
    expect(before[0]).toBeGreaterThan(before[1] + 4)
    expect(Math.abs(after[0] - before[0])).toBeLessThanOrEqual(2)
    expect(Math.abs(after[1] - before[1])).toBeLessThanOrEqual(2)
  })

  test('a giant turns the red of its soot', () => {
    const at = (soot: number): Framebuffer => {
      const fb = new Framebuffer(W, H)
      drawGiantBall(fb, W / 2, H / 2, 14, ID, 0.3, 1, soot)
      return fb
    }
    const disc = Math.PI * 14 ** 2
    expect(changed(at(1), at(0))).toBeGreaterThan(disc / 3)
    steps.slice(1).forEach((s, k) => expect(changed(at(s), at(steps[k]))).toBeLessThan(disc / 6))
  })
})

describe('the sheets that are kept', () => {
  const fb = new Framebuffer(W, H)
  const soot = (id: number, time = 1): void => drawMark(fb, SOOT_BRUSH, { x: W / 2, y: H / 2, r: 6, id, dim: 1, open: 1 }, null, time)
  const rest = (frames: number): void => {
    for (let k = 0; k < frames; k++) {
      restMarkLayer()
    }
  }

  test('are never more than may be kept, none is pushed out, and those not seen are let go', () => {
    rest(3 * MARK_LAYER.rest)
    expect(keptMarks()).toBe(0)
    for (let id = 1; id <= MARK_LAYER.kept + 9; id++) {
      soot(id)
    }
    expect(keptMarks()).toBe(MARK_LAYER.kept)
    for (let k = 0; k < 3 * MARK_LAYER.rest; k++) {
      restMarkLayer()
      soot(1)
    }
    expect(keptMarks()).toBe(1)
  })

  test('one too many is drawn all the same', () => {
    rest(3 * MARK_LAYER.rest)
    for (let id = 1; id <= MARK_LAYER.kept; id++) {
      soot(id)
    }
    const over = new Framebuffer(W, H)
    drawMark(over, SOOT_BRUSH, { x: W / 2, y: H / 2, r: 6, id: 99999, dim: 1, open: 1 }, null, 1)
    expect(changed(over, new Framebuffer(W, H))).toBeGreaterThan(100)
  })
})

/* Stands for whatever a card asks about: it answers each question with itself, and counts as nothing. */
function anything(over: Record<string, unknown> = {}): unknown {
  const self: unknown = new Proxy(() => self, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === Symbol.iterator ? [][Symbol.iterator] : key in over ? over[key as string] : self),
  })
  return self
}

describe('the card says what its star wears', () => {
  test('a star of a pair', () => {
    const frame = frameOf({ mass: 6 * SUN, pair: [4 * SUN, 2 * SUN] })
    wear(ID ^ COMPANION_SALT, { dust: 1 })
    const [a, b] = ([0, 1] as const).map((sun) => pairStarCard(SEED, frame, 0, sun, 3, 'Kepler', { name: 'Kepler', designation: 'LB-1' } as never)!)
    expect(JSON.stringify(a.lines)).not.toContain('struck')
    expect(JSON.stringify(b.lines)).toContain('struck by something huge')
    expect(JSON.stringify(b.look)).toContain('"dust":1')
  })

  test('a star alone, and none that wears nothing', () => {
    const said = (giant: boolean): string => {
      const shown: unknown[] = []
      const card = anything({ show: (lines: unknown) => shown.push(lines), renaming: false })
      const naming = anything({ namingOf: () => ({ name: 'Bo', designation: 'LB-1' }), notesOf: () => [] })
      const lookup = anything({ hostSpecOf: () => ({ designation: 'LB-1', planets: [], belts: [] }), quietFlag: () => 0, comets: () => undefined })
      const phase = new CardPhase({
        params: { seed: SEED }, camera: {}, scene: {}, cam: anything(), selection: { id: ID }, card, savedBook: anything(), naming, galaxyWatch: anything({ heartTitle: () => null, sel: null }), rogueCauses: anything(), settingsUi: {},
        selector: { planet: null, sun: null, sunChosen: false }, lookup, markers: anything(), closeUp: anything({ closeShown: () => false, city: null }), fateEnd: { ended: false }, ended: anything(), civPage: anything({ cardFor: () => ({ view: null }), trafficFor: () => null }), speed: { paused: false }, hand: anything(), worldViews: anything(),
      } as unknown as CardPhaseDeps)
      const c = new TickContext()
      c.index = 0
      phase.show(c, frameOf({ giant }))
      return JSON.stringify(shown)
    }
    expect(said(true)).not.toContain('Carbon giant')
    wear(ID, { soot: 1 })
    expect(said(true)).toContain('Carbon giant')
    wear(ID, { bow: 1, speed: 3 })
    expect(said(false)).toContain('Its partner blew up')
    wear(ID, { dust: 1 })
    expect(said(false)).toContain('dusted')
  })
})
