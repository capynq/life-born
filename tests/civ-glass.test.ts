import { describe, expect, test } from 'bun:test'
import { edgeInk, MAP_INK } from '../src/render/civInk'
import { Framebuffer } from '../src/render/framebuffer'
import { CivGlass } from '../src/render/glass/civGlass'
import { Drift } from '../src/render/glass/drift'
import { Focus } from '../src/render/glass/focus'
import { BANDS, FOCUS_S, REACH_PX } from '../src/render/glass/glass.constants'
import { GLASS_BASE, GLASS_HEX } from '../src/render/glass/glassPalette'
import { glassInks } from '../src/render/glass/glassInks'
import { HELD, roomFor } from '../src/render/glass/held'
import { drawLanes, type Lane } from '../src/render/glass/lanes'
import { drawShareRing, type ShareRing } from '../src/render/glass/shareRing'
import { StepBack } from '../src/render/glass/stepBack'
import { C } from '../src/render/palette'
import { emptyScene, type CivScene } from '../src/render/territoryScene'

/* The stained-glass ground (LB-133, design A): the nearest held star owns the spot, one thin coast goes round it, and nothing on it is dithered, striped or flickering. */

const W = 80
const H = 50
const REACH = 12

interface Spec {
  x: number
  y: number
  civ: number
  hue?: number
  tone?: number
  flags?: number
  grown?: number
}

function sceneOf(stars: readonly Spec[], over: Partial<CivScene['glass']> = {}): CivScene {
  const scene = emptyScene()
  const held = roomFor(scene.held, stars.length)
  stars.forEach((s, k) => {
    held.x[k] = s.x
    held.y[k] = s.y
    held.core[k] = 1
    held.plate[k] = 0
    held.grown[k] = s.grown ?? 1
    held.civ[k] = s.civ
    held.id[k] = 100 + k
    held.hue[k] = s.hue ?? s.civ % 8
    held.tone[k] = s.tone ?? 0
    held.flags[k] = s.flags ?? 0
  })
  held.n = stars.length
  scene.held = held
  scene.view = true
  scene.pose = { x: W / 2, y: H / 2, zoom: 1 }
  scene.glass = { ...scene.glass, reach: REACH, ...over }
  return scene
}

function under(scene: CivScene, glass = new CivGlass(), fill: number = C.void): Uint8Array {
  const fb = new Framebuffer(W, H)
  fb.pixels.fill(fill)
  glass.under(fb, scene)
  return fb.pixels
}

const at = (pixels: Uint8Array, x: number, y: number): number => pixels[y * W + x]
/* The hue a pane pixel is in, -1 for no pane. */
const paneHue = (ink: number): number => (ink >= GLASS_BASE && ink < GLASS_BASE + GLASS_HEX.length ? Math.floor((ink - GLASS_BASE) / 4) : -1)
const inside = (x: number, y: number, s: Spec, r: number): boolean => Math.hypot(x - s.x, y - s.y) < r

describe('the ground', () => {
  test('with no held star nothing is drawn', () => {
    expect(under(sceneOf([])).every((p) => p === C.void)).toBe(true)
  })

  test('each spot belongs to the people whose star is nearest, out to the reach, with a thin coast round it and no dither inside', () => {
    const stars: Spec[] = [{ x: 24, y: 25, civ: 1 }, { x: 38, y: 22, civ: 2 }, { x: 31, y: 36, civ: 3 }]
    const pixels = under(sceneOf(stars))
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = stars.map((s) => Math.hypot(x - s.x, y - s.y))
        const near = d.indexOf(Math.min(...d))
        const ink = at(pixels, x, y)
        if (d[near] > REACH + 1) {
          expect(ink).toBe(C.void)
        } else if (d[near] < REACH - 1.5) {
          const other = Math.min(...d.filter((_, k) => k !== near))
          if (other - d[near] > 2.5) {
            expect(paneHue(ink)).toBe(stars[near].civ)
          }
        }
      }
    }
    const inks = glassInks(1, 0)
    expect(at(pixels, 24 - REACH, 25)).toBe(inks.coast)
    expect(at(pixels, 24 - REACH + 1, 25)).toBe(inks.panes[inks.ground])
  })

  test('stars of one people run together with no line between them', () => {
    const pixels = under(sceneOf([{ x: 30, y: 25, civ: 1 }, { x: 44, y: 25, civ: 1 }]))
    const inks = glassInks(1, 0)
    for (let x = 22; x < 52; x++) {
      expect(at(pixels, x, 25)).toBe(inks.panes[inks.ground])
    }
  })

  test('two peoples of one hue: the second in lighter glass, a third in a frame, and a line of dark between two that look alike', () => {
    const pair = (a: number, b: number): Uint8Array => under(sceneOf([{ x: 34, y: 25, civ: 1, hue: 3, tone: a }, { x: 46, y: 25, civ: 2, hue: 3, tone: b }]))
    const lighter = pair(0, 1)
    expect(at(lighter, 30, 25)).toBe(glassInks(3, 0).panes[0])
    expect(at(lighter, 50, 25)).toBe(glassInks(3, 1).panes[1])
    const framed = pair(0, 2)
    expect([39, 40, 41].map((x) => at(framed, x, 25))).toContain(glassInks(3, 2).rim)
    const alike = pair(0, 0)
    expect([39, 40, 41].map((x) => at(alike, x, 25))).toContain(C.void)
  })

  test('a civil war: the rebels\' glass is lighter and a coral line runs where the two sides touch, and nowhere else', () => {
    const war = HELD.war
    const stars: Spec[] = [{ x: 34, y: 25, civ: 1, flags: war }, { x: 46, y: 25, civ: 1, flags: war | HELD.rebel }]
    const pixels = under(sceneOf(stars))
    const { panes } = glassInks(1, 0)
    expect(at(pixels, 30, 25)).toBe(panes[0])
    expect(at(pixels, 50, 25)).toBe(panes[1])
    const front = [...pixels].flatMap((p, k) => (p === MAP_INK.front ? [k % W] : []))
    expect(front.length).toBeGreaterThan(8)
    expect(front.every((x) => x >= 39 && x <= 41)).toBe(true)
    expect(under(sceneOf(stars.map((s) => ({ ...s, flags: s.flags! & ~war })))).includes(MAP_INK.front)).toBe(false)
  })

  test('an ended people leaves grey ground that shrinks, and a living people\'s star takes the spot first', () => {
    const ended = (grown: number): number => under(sceneOf([{ x: 40, y: 25, civ: 1, flags: HELD.ended, grown }])).filter((p) => p !== C.void).length
    expect(ended(1)).toBeGreaterThan(ended(0.5))
    expect(ended(0)).toBe(0)
    const both = under(sceneOf([{ x: 46, y: 25, civ: 2 }, { x: 40, y: 25, civ: 1, flags: HELD.ended }]))
    expect(paneHue(at(both, 41, 25))).toBe(2)
    expect(at(both, 31, 25)).toBe(MAP_INK.sharedWash)
  })

  test('art shows through a pane as the same hue, lighter where the art is light', () => {
    const inks = glassInks(1, 0)
    const ink = (fill: number): number => at(under(sceneOf([{ x: 40, y: 25, civ: 1 }]), new CivGlass(), fill), 40, 25)
    expect(ink(C.void)).toBe(inks.panes[0])
    expect(inks.panes.indexOf(ink(C.white))).toBeGreaterThan(0)
  })

  test('without the civilisations view only the coast is drawn', () => {
    const scene = sceneOf([{ x: 40, y: 25, civ: 1 }])
    scene.view = false
    const pixels = under(scene)
    expect(new Set(pixels)).toEqual(new Set([C.void, glassInks(1, 0).coast]))
  })

  test('without the view a civil war still shows its front, and no other line inside', () => {
    const scene = sceneOf([{ x: 34, y: 25, civ: 1, flags: HELD.war }, { x: 46, y: 25, civ: 1, flags: HELD.war | HELD.rebel }])
    scene.view = false
    const pixels = under(scene)
    expect(pixels.filter((p) => p === MAP_INK.front).length).toBeGreaterThan(8)
    expect(new Set(pixels)).toEqual(new Set([C.void, glassInks(1, 0).coast, MAP_INK.front]))
  })

  test('no pane covers a pixel a dead star\'s cloud wrote', () => {
    const fb = new Framebuffer(W, H)
    const back = new StepBack()
    back.begin(fb)
    back.keepDrawn(fb, () => {
      fb.pixels[25 * W + 40] = C.white
    })
    new CivGlass().under(fb, sceneOf([{ x: 40, y: 25, civ: 1 }]), back.covered)
    expect(fb.pixels[25 * W + 40]).toBe(C.white)
    back.apply(fb, 0.4)
    expect(fb.pixels[25 * W + 40]).toBe(C.white)
  })
})

describe('a pick and a hover', () => {
  const stars: Spec[] = [{ x: 30, y: 25, civ: 1 }, { x: 56, y: 25, civ: 2 }]

  test('the chosen people\'s glass and coast light up, the other loses its colour but keeps a coast', () => {
    const pixels = under(sceneOf(stars, { chosen: 1 }))
    const own = glassInks(1, 0)
    expect(own.panes.indexOf(at(pixels, 27, 25))).toBe(own.ground + 3)
    expect(own.panes.indexOf(at(pixels, 30 - REACH + 2, 25))).toBe(own.ground + 2)
    expect(at(pixels, 30 - REACH, 25)).toBe(own.pale)
    expect(at(pixels, 60, 25)).toBe(MAP_INK.sharedWash)
    expect(at(pixels, 56 + REACH, 25)).toBe(C.navy)
  })

  test('the pointer lights a people\'s coast and nothing else', () => {
    const calm = under(sceneOf(stars))
    const lit = under(sceneOf(stars, { hovered: 2 }))
    const changed = [...lit].flatMap((p, k) => (p === calm[k] ? [] : [p]))
    expect(changed.length).toBeGreaterThan(20)
    expect(changed.every((p) => p === edgeInk(2))).toBe(true)
  })

  test('a pick eases in and out over the focus time, and lands at once when nothing may move', () => {
    const focus = new Focus()
    focus.update(-1, 0, true)
    focus.update(1, 0.01, true)
    expect(focus.of(1)).toBeGreaterThan(0)
    expect(focus.of(1)).toBeLessThan(0.1)
    expect(focus.lit(2)).toBe(true)
    focus.update(1, 0.02 + FOCUS_S, true)
    expect([focus.of(1), focus.of(2)]).toEqual([1, -1])
    focus.update(-1, 0.03 + FOCUS_S, true)
    expect(focus.of(1)).toBeGreaterThan(0.9)
    focus.update(-1, 9, true)
    expect([focus.of(1), focus.of(2)]).toEqual([0, 0])
    focus.update(2, 9.001, false)
    expect([focus.of(1), focus.of(2)]).toEqual([-1, 1])
  })
})

describe('the ground while the world moves', () => {
  const crowd = (shift: (k: number) => number): Spec[] => Array.from({ length: 24 }, (_, k) => ({ x: 8 + ((k * 29) % 64) + shift(k), y: 6 + ((k * 17) % 38), civ: 1 + (k % 5) }))
  const live = (stars: readonly Spec[], time: number): CivScene => {
    const scene = sceneOf(stars)
    scene.at = time
    scene.stale = 1
    return scene
  }

  test('live, it settles by bands to exactly what a whole settle gives, and then stands still', () => {
    const glass = new CivGlass()
    let pixels = under(live(crowd(() => 0), 0), glass)
    for (let k = 1; k < 200; k++) {
      pixels = under(live(crowd(() => 0), k / 60), glass)
    }
    expect([...pixels]).toEqual([...under(sceneOf(crowd(() => 0)))])
    const { settles } = glass.ground
    under(live(crowd(() => 0), 4), glass)
    expect(glass.ground.settles).toBe(settles)
  })

  test('a star that comes nearer takes the ground within one pass over the bands', () => {
    const pair = (dx: number): Spec[] => [{ x: 36 + dx, y: 25, civ: 1 }, { x: 45 + dx, y: 25, civ: 2 }]
    const glass = new CivGlass()
    const sideAt = (dx: number, tick: number): number => paneHue(at(under(live(pair(dx), tick / 60), glass), 40, 24))
    for (let k = 0; k < 60; k++) {
      sideAt(0, k)
    }
    expect(sideAt(0, 60)).toBe(1)
    let ticks = 1
    while (ticks < 20 && sideAt(-3, 60 + ticks) !== 2) {
      ticks++
    }
    expect(ticks).toBeLessThanOrEqual(BANDS)
  })

  test('while stars stream the edges stay clean: hardly more cells with an odd neighbour than the exact picture has', () => {
    const stream = (tick: number): Spec[] => crowd((k) => ((k % 5) - 2) * tick * 0.12)
    const ragged = (pixels: Uint8Array): number => {
      let n = 0
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          const own = paneHue(at(pixels, x, y))
          n += [at(pixels, x - 1, y), at(pixels, x + 1, y), at(pixels, x, y - 1), at(pixels, x, y + 1)].filter((p) => paneHue(p) === own).length < 2 ? 1 : 0
        }
      }
      return n
    }
    const glass = new CivGlass()
    let moving = 0
    let exact = 0
    for (let k = 0; k < 80; k++) {
      const pixels = under(live(stream(k), k / 60), glass)
      if (k >= 20) {
        moving += ragged(pixels)
        exact += ragged(under(sceneOf(stream(k))))
      }
    }
    expect(moving).toBeLessThan(exact * 1.1)
  })

  test('on a fast clock the whole ground settles at once: no band trails behind its stars', () => {
    const glass = new CivGlass()
    const far = (tick: number): Spec[] => crowd((k) => ((k % 5) - 2) * tick * 1.5)
    for (let k = 0; k < 12; k++) {
      const pixels = under(live(far(k), k / 60), glass)
      if (k > 0) {
        expect([...pixels]).toEqual([...under(sceneOf(far(k)))])
      }
    }
  })

  test('the drift of the stars is known though some come into view and others leave it', () => {
    const drift = new Drift()
    const held = (from: number, dx: number): CivScene['held'] => {
      const { held: h } = sceneOf(Array.from({ length: 20 }, (_, k) => ({ x: 3 * (from + k) + dx, y: 9, civ: 1 })))
      for (let k = 0; k < h.n; k++) {
        h.id[k] = 100 + from + k
      }
      return h
    }
    expect(drift.step(held(0, 0), 0, 0, 1)).toBe(0)
    expect(drift.step(held(2, 1.5), 0, 0, 1)).toBeCloseTo(1.5)
    expect(drift.step(held(0, 4), 0, 0, 1)).toBeCloseTo(2.5)
    expect(drift.step(held(0, 4), 0, 0, 2)).toBeCloseTo(2.5)
    expect(drift.step(held(0, 4), 0, 0, 2)).toBe(0)
  })

  test('after a thousand peoples have come and gone the ground still shows the right ones', () => {
    const glass = new CivGlass()
    for (let k = 0; k < 40; k++) {
      under(live(Array.from({ length: 30 }, (_, c) => ({ x: 40, y: 25, civ: 100 + k * 30 + c })), k / 60), glass)
    }
    const stars: Spec[] = [{ x: 30, y: 25, civ: 1 }, { x: 56, y: 25, civ: 2 }]
    under(live(stars, 1), glass)
    for (let k = 0; k < 90; k++) {
      under(live(stars, 1 + k / 60), glass)
    }
    expect([...under(live(stars, 3), glass)]).toEqual([...under(sceneOf(stars))])
  })

  test('a pan slides the settled ground whole', () => {
    const stars = crowd(() => 0)
    const pose = (dx: number): CivScene => {
      const scene = sceneOf(stars.map((s) => ({ ...s, x: s.x - dx })))
      scene.pose.x += dx
      return scene
    }
    const a = under(pose(0))
    const b = under(pose(3))
    let same = 0
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W - 3; x++) {
        same += at(a, x + 3, y) === at(b, x, y) ? 1 : 0
      }
    }
    expect(same / (H * (W - 3))).toBeGreaterThan(0.99)
  })

  test('ground across the box\'s seam comes from the stars\' nearest images, as they are placed on screen', () => {
    const stars: Spec[] = [{ x: -4, y: 25, civ: 1 }, { x: W + 4, y: 25, civ: 2 }]
    const pixels = under(sceneOf(stars))
    expect(paneHue(at(pixels, 0, 25))).toBe(1)
    expect(paneHue(at(pixels, W - 1, 25))).toBe(2)
    expect(at(pixels, W / 2, 25)).toBe(C.void)
    expect(inside(0, 25, stars[0], REACH_PX[1])).toBe(true)
  })
})

describe('the ground on a full-size frame, tick by tick', () => {
  const FULL = { w: 640, h: 360 }
  /* Stars spread past the frame, in world units round its middle. */
  const field = Array.from({ length: 500 }, (_, k) => ({ x: ((k * 7919) % 2000) - 1000 + ((k * 0.618) % 1), y: ((k * 6007) % 700) - 350 + ((k * 0.414) % 1), civ: 1 + (k % 11) }))
  const seen = (x: number, zoom: number, stale: number, glass: CivGlass): Uint8Array => {
    const inView = field.map((s) => ({ ...s, x: FULL.w / 2 + (s.x - x) * zoom, y: FULL.h / 2 + s.y * zoom }))
    const scene = sceneOf(inView, { reach: 14 * zoom })
    scene.pose = { x, y: 0, zoom }
    scene.stale = stale
    const fb = new Framebuffer(FULL.w, FULL.h)
    glass.under(fb, scene)
    return fb.pixels
  }
  const wrong = (x: number, zoom: number, glass: CivGlass): number => {
    const live = seen(x, zoom, 1, glass)
    const exact = seen(x, zoom, 0, new CivGlass())
    return live.reduce((n, p, k) => n + (p === exact[k] ? 0 : 1), 0)
  }
  const settled = (): CivGlass => {
    const glass = new CivGlass()
    for (let k = 0; k < 12; k++) {
      seen(0, 1, 1, glass)
    }
    return glass
  }

  test('a long pan at any speed leaves no pixel bare or wrong, nor does one after it on a paused map', () => {
    for (const speed of [1, 7, 23, 90]) {
      const glass = settled()
      let x = 0
      for (let k = 0; k < 20; k++) {
        x += speed
        expect(wrong(x, 1, glass)).toBe(0)
      }
      for (let k = 0; k < 10; k++) {
        seen(x, 1, 1, glass)
      }
      expect(wrong(x - 22, 1, glass)).toBe(0)
    }
  })

  test('a chosen people has no rim along an edge of the view after a pan of any length', () => {
    const own = Array.from({ length: 900 }, (_, k) => ({ x: ((k * 7919) % 1000) - 500 + ((k * 0.618) % 1), y: ((k * 6007) % 700) - 350 + ((k * 0.414) % 1), civ: 1 }))
    const look = (dx: number, dy: number, stale: number, glass: CivGlass): Uint8Array => {
      const scene = sceneOf(own.map((s) => ({ ...s, x: FULL.w / 2 + s.x + dx, y: FULL.h / 2 + s.y + dy })), { reach: 30, chosen: 1 })
      scene.pose = { x: -dx, y: -dy, zoom: 1 }
      scene.stale = stale
      const fb = new Framebuffer(FULL.w, FULL.h)
      glass.under(fb, scene)
      return fb.pixels
    }
    for (const far of [20, 21, 22, 23, 24, 25]) {
      for (const [dx, dy] of [[far, 0], [-far, 0], [0, far], [0, -far]]) {
        const glass = new CivGlass()
        for (const [x, y] of [[0, 0], [dx, dy]]) {
          for (let k = 0; k < 12; k++) {
            look(x, y, 1, glass)
          }
        }
        const exact = look(dx, dy, 0, new CivGlass())
        expect(look(dx, dy, 1, glass).reduce((n, p, k) => n + (p === exact[k] ? 0 : 1), 0)).toBe(0)
      }
    }
  })

  test('a zoom out, and a pan straight after it, leaves no pixel bare or wrong', () => {
    const glass = settled()
    let zoom = 1
    for (let k = 0; k < 20; k++) {
      zoom *= 0.98
      expect(wrong(0, zoom, glass)).toBe(0)
    }
    expect(wrong(20, zoom, glass)).toBe(0)
  })

  test('a still star whose plates grow takes its wider ground, though the map has come to rest', () => {
    const glass = new CivGlass()
    const plated = (plate: number, stale: number, on: CivGlass): Uint8Array => {
      const scene = sceneOf([{ x: 40, y: 25, civ: 1 }])
      scene.held.plate[0] = plate
      scene.held.core[0] = Math.max(1, plate)
      scene.stale = stale
      return under(scene, on)
    }
    for (let k = 0; k < 20; k++) {
      plated(0, 1, glass)
    }
    for (let k = 0; k < BANDS; k++) {
      plated(8, 1, glass)
    }
    expect([...plated(8, 1, glass)]).toEqual([...plated(8, 0, new CivGlass())])
  })
})

describe('the lanes', () => {
  const lane = (level: number, seed: number, shown = 1): Lane => ({ civ: 1, hue: 1, tone: 0, level, busy: 2 ** level, ax: 0, ay: 10, bx: 600, by: 10, mx: 300, my: 10, length: 600, seed, shown })
  /* Where the lights' heads are, beside a busier lane that leads. */
  const heads = (level: number, seed: number, flow: number, shown = 1): Set<number> => {
    const fb = new Framebuffer(620, 40)
    drawLanes(fb, [lane(level, seed, shown), { ...lane(3, 1), busy: 99, ay: 30, by: 30, my: 30 }], flow, new Focus())
    const head = level > 1 ? MAP_INK.ship : edgeInk(1)
    return new Set(Array.from({ length: 620 }, (_, x) => x).filter((x) => fb.pixels[10 * 620 + x] === head))
  }

  test('as a lane grows busier every light stays where it is, and new ones only come between them', () => {
    let more = 0
    for (const seed of [12345, 77, 901]) {
      for (const flow of [100, 100.37, 5000.5]) {
        for (const shown of [1, 0.5]) {
          for (let level = 0; level < 3; level++) {
            const now = heads(level, seed, flow, shown)
            const next = heads(level + 1, seed, flow, shown)
            expect(now.size).toBeGreaterThan(0)
            expect([...now].filter((x) => !next.has(x))).toEqual([])
            more += next.size - now.size
          }
        }
      }
    }
    expect(more).toBeGreaterThan(20)
  })

  test('a chosen people\'s main lanes are whole from the first moment, while busier lanes of others still fade', () => {
    const focus = new Focus()
    focus.update(-1, 0, true)
    focus.update(1, FOCUS_S / 2, true)
    const fb = new Framebuffer(620, 400)
    const others = Array.from({ length: 300 }, (_, k): Lane => ({ ...lane(3, 50 + k), civ: 2, busy: 1000 + k, ay: 30, by: 30, my: 30 }))
    const own = [0, 1, 2].map((k): Lane => ({ ...lane(1, k), ay: 100 + k * 50, by: 100 + k * 50, my: 100 + k * 50 }))
    drawLanes(fb, [...others, ...own], 0, focus)
    for (const l of own) {
      expect(fb.pixels.slice(l.ay * 620 + 200, l.ay * 620 + 400).every((p) => p !== 0)).toBe(true)
    }
  })

  test('a chosen people\'s main lane is a lit line from end to end, any other a thread of dots at most', () => {
    const lit = (chosen: number): number => {
      const fb = new Framebuffer(620, 40)
      const focus = new Focus()
      focus.update(chosen, 0, false)
      drawLanes(fb, [lane(2, 7)], 0, focus)
      return fb.pixels.subarray(10 * 620, 11 * 620).reduce((n, p) => n + (p === C.void ? 0 : 1), 0)
    }
    expect(lit(1)).toBeGreaterThan(580)
    expect(lit(-1)).toBeLessThan(300)
  })
})

describe('the share ring', () => {
  const ring = (trades: boolean): ShareRing => ({ x: 40, y: 25, r: 14, alpha: 1, arcs: [{ civ: 1, hue: 1, end: 0.5, trades }, { civ: 2, hue: 2, end: 0.75, trades: false }] })
  const drawn = (r: ShareRing, flow = 0, focus = new Focus()): Uint8Array => {
    const fb = new Framebuffer(W, H)
    drawShareRing(fb, r, focus, flow)
    return fb.pixels
  }

  test('an arc is as long as its people\'s share, and the stars nobody holds stay dark', () => {
    const count = (ink: number): number => drawn(ring(false)).filter((p) => p === ink).length
    const one = count(edgeInk(1))
    expect(one / count(edgeInk(2))).toBeGreaterThan(1.6)
    expect(one / count(edgeInk(2))).toBeLessThan(2.4)
    expect(count(C.navy)).toBeGreaterThan(20)
  })

  test('a light runs along the arc of a people that trades, and only there', () => {
    const light = (flow: number, trades = true): number => drawn(ring(trades), flow).indexOf(MAP_INK.ship)
    expect(light(0, false)).toBe(-1)
    expect(light(0.5)).toBeGreaterThan(0)
    expect(light(1)).not.toBe(light(0.5))
  })
})
