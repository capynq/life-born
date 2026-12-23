import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Markers, type MarkersDeps } from '../src/app/markers'
import { civSceneOf } from '../src/app/civScene'
import { selfTarget } from '../src/render/closeSelfSize'
import { Camera, systemViewAlpha } from '../src/render/camera'
import { lodGrow, Z0 } from '../src/render/closeup'
import { Framebuffer } from '../src/render/framebuffer'
import { drawMapStar } from '../src/render/mapStar'
import { mapPairPoints, pairPoints } from '../src/render/pairs'
import { pickBody } from '../src/render/pick'
import { drawnPlanetPx } from '../src/render/planetSize'
import { SYSTEM_PAIR_MIN_ALPHA } from '../src/render/sceneMath'
import { drawRogue, lostWorldPx } from '../src/render/smallBodies'
import { SPRITE_MAX_PX } from '../src/render/star.constants'
import { bodyDiscPx, starDiscs, starReachPx } from '../src/render/starDisc'
import { GIANT_CORE_CAP_PX } from '../src/render/stars'
import { giantSizeAt, onScreen, starBasePx } from '../src/render/starSize'
import { swarmBasePx } from '../src/render/swarmSize'
import { moonPathsPx } from '../src/render/moonLayout'
import { SpriteBook } from '../src/render/starSprite'
import { drawBodies } from '../src/render/sceneBodies'
import { drawWorldsOver, markWorldsOver } from '../src/render/frontWorlds'
import { MapHoles } from '../src/render/sceneHoles'
import type { MemberYield } from '../src/render/memberYield'
import { planetAnchorInto } from '../src/render/planetGeometry'
import type { SceneState, SystemRoster } from '../src/render/sceneState'
import type { SwarmStars } from '../src/render/swarmStars'
import { habitabilityLight } from '../src/systems/habitability'
import { Flag, Kind, radiusFor } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems'
import { drawnOrbitRadius } from '../src/systems/drawn'
import type { PairDisplay } from '../src/systems/pairDisplay'

const SEED = 1
const W = 240
const H = 160

interface Host {
  mass: number
  flags?: number
  life?: number
  age?: number
  id?: number
  pair?: [stage: number, a: number, b: number, sep: number]
}

function viewOf({ mass, flags = 0, life = 0.5, age = 500, id = 7, pair = [0, 0, 0, 0] }: Host) {
  return {
    count: 1,
    kind: [Kind.Star],
    x: [0],
    y: [0],
    radius: [radiusFor(Kind.Star, mass)],
    mass: [mass],
    flags: [flags],
    life: [life],
    age: [age],
    id: [id],
    sysId: [id],
    pairStage: [pair[0]],
    pairMassA: [pair[1]],
    pairMassB: [pair[2]],
    pairSep: [pair[3]],
  }
}

function drawn(host: Host, zoom: number): Framebuffer {
  const fb = new Framebuffer(W, H)
  drawMapStar(fb, viewOf(host), 0, { seed: SEED, id: host.id ?? 7, sx: W / 2, sy: H / 2, zoom, pair: null, dim: 1, haloDim: 1, lift: 0, realTime: 0, systemTime: 0, systemAlpha: systemViewAlpha(zoom * ART_SCALE) })
  return fb
}

describe('a pair between the map and the system view', () => {
  const pair: PairDisplay = { regime: 'close', stage: 'pair', mA: 14, mB: 7, sep: 0.05, lum: 1, lightMass: 14, a0: 0.05, e: 0, omega: 0, m0: 1 }

  test('never jumps, at any zoom of the way and at any time', () => {
    for (let zoom = 14; zoom < 60; zoom *= 1.05) {
      const shown = systemViewAlpha(zoom * ART_SCALE) / SYSTEM_PAIR_MIN_ALPHA
      const discs = { a: 5.5, b: 4.5, giant: false }
      const own = pairPoints(pair, 0, 0, zoom, 0, discs, { ax: 0, ay: 0, bx: 0, by: 0 })
      const reach = Math.hypot(own.bx, own.by)
      let before: { x: number; y: number } | null = null
      for (let t = 0; t < 40; t += 0.01) {
        const p = mapPairPoints(pair, 0, 0, zoom, t, shown, discs)
        if (before !== null) {
          expect(Math.hypot(p.bx - before.x, p.by - before.y)).toBeLessThan(0.1 * reach)
        }
        before = { x: p.bx, y: p.by }
      }
    }
  })

  test('is the system view\'s pair where that takes over', () => {
    const discs = { a: 5.5, b: 4.5, giant: false }
    for (const t of [0, 3.3, 987]) {
      const map = { ...mapPairPoints(pair, 0, 0, 40, t, 1, discs) }
      const system = pairPoints(pair, 0, 0, 40, t, discs)
      expect(map.bx).toBeCloseTo(system.bx, 9)
      expect(map.ay).toBeCloseTo(system.ay, 9)
    }
  })

  test('has a companion that is never lost inside a giant', () => {
    for (const mA of [3, 14, 30, 60]) {
      for (const mB of [1, 3, 14]) {
        for (let zoom = 0.05; zoom < 60; zoom *= 1.1) {
          const view = viewOf({ mass: mA + mB, flags: Flag.Giant, life: 0.95, pair: [1, mA, mB, 0.05] })
          const host = { ...pair, mA, mB }
          const { a, b } = starDiscs(view, 0, zoom, SEED, host)
          if (b === 0) {
            continue
          }
          const p = pairPoints(host, 0, 0, zoom, 0, { a, b, giant: true })
          expect(Math.hypot(p.ax - p.bx, p.ay - p.by) + b).toBeGreaterThan(a + 0.5)
        }
      }
    }
  })

  test('with a giant is one giant from afar', () => {
    const paint = (one: PairDisplay | null): Framebuffer => {
      const fb = new Framebuffer(60, 60)
      const view = viewOf({ mass: 24, flags: Flag.Giant, life: 0.95 })
      drawMapStar(fb, view as never, 0, { seed: SEED, id: 1, sx: 30, sy: 30, zoom: 0.3, pair: one, dim: 1, haloDim: 1, lift: 0, realTime: 0, systemTime: 0, systemAlpha: 0 })
      return fb
    }
    const [two, single] = [paint({ ...pair, mA: 14, mB: 10 }), paint(null)]
    expect(two.pixels).toEqual(single.pixels)
    expect(two.emissive).toEqual(single.emissive)
    expect(starDiscs(viewOf({ mass: 24, flags: Flag.Giant, life: 0.95 }), 0, 60, SEED, { ...pair, mA: 14, mB: 10 }).b).toBeGreaterThan(1)
  })

  test('draws the living star of a dead one as the giant it is', () => {
    const giant = starDiscs(viewOf({ mass: 20, flags: Flag.Giant, life: 0.95 }), 0, 60, SEED, { ...pair, stage: 'wdStar', mA: 4, mB: 16 })
    expect(giant.b).toBeGreaterThan(6)
    expect(giant.a).toBeLessThan(2)
  })
})

describe('a star among its worlds', () => {
  test('never shrinks on the way in, changes by a pixel at a time, and is its close-up\'s at Z0', () => {
    for (const host of [{ mass: 1 }, { mass: 12 }, { mass: 60 }, { mass: 60, age: 2 }, { mass: 14, flags: Flag.Giant, life: 0.95 }]) {
      const view = viewOf(host)
      let before = starDiscs(view, 0, 0.2, SEED, null).a
      for (let zoom = 0.2; zoom < Z0; zoom *= 1.01) {
        const now = starDiscs(view, 0, zoom, SEED, null).a
        expect(now).toBeGreaterThanOrEqual(before)
        expect(now - before).toBeLessThanOrEqual(1)
        before = now
      }
      const focus = { kind: 'star' as const, protostar: false, disc: null, age: view.age[0], mass: host.mass, life: view.life[0], giant: view.flags[0] !== 0 }
      expect(Math.abs(starDiscs(view, 0, Z0, SEED, null).a - selfTarget(focus).basePx)).toBeLessThanOrEqual(0.5)
    }
  })

  test('hides none of them: every world whose path runs under its disc is drawn over it', () => {
    let [under, over] = [0, 0]
    for (const zoom of [18, 32, 60]) {
      for (let id = 1; id <= 60; id++) {
        const system = systemOfStar(SEED, id)
        const near = system.planets.filter((p) => drawnOrbitRadius(p.x * (1 - p.e)) * zoom + drawnPlanetPx(system, p, zoom) < 5.5)
        if (near.length === 0) {
          continue
        }
        const camera = new Camera()
        camera.setView(W, H)
        camera.zoom = zoom
        const slot = { index: 0, id, sx: W / 2, sy: H / 2, spec: system, full: system, light: habitabilityLight(60, null), pair: null }
        const roster = { count: 1, slots: [slot] } as unknown as SystemRoster
        const state = { epoch: 'cosmos', time: 0, realTime: 0, systemTime: 3 } as SceneState
        markWorldsOver(roster, viewOf({ mass: 60, id }) as never, camera, state, SEED, new Map())
        const fb = new Framebuffer(W, H)
        drawWorldsOver(fb, roster, camera, state, 1)
        for (const p of near) {
          under++
          over += ((roster.slots[0].over ?? 0) >> p.index) & 1
          const at = planetAnchorInto({ x: 0, y: 0 }, W / 2, H / 2, zoom, p, 3)
          expect(fb.pixels[Math.round(at.y) * W + Math.round(at.x)]).not.toBe(0)
        }
        markWorldsOver(roster, viewOf({ mass: 60, id }) as never, camera, state, SEED, new Map([[id, true]]))
        expect(roster.slots[0].over).toBe(0)
      }
    }
    expect(under).toBeGreaterThan(20)
    expect(over).toBe(under)
  })

  test('nor does either sun of a close pair, and a world comes over with its moons and its ring', () => {
    let [moons, beyond] = [0, 0]
    const zoom = 60
    const camera = new Camera()
    camera.setView(W, H)
    camera.zoom = zoom
    const state = { epoch: 'cosmos', time: 0, realTime: 0, systemTime: 3 } as SceneState
    for (let id = 1; id <= 600; id++) {
      const system = systemOfStar(SEED, id)
      for (const host of [{ mass: 21, id, pair: [1, 14, 7, 0.25] }, { mass: 25, id, flags: Flag.Giant, life: 1 }] as Host[]) {
        const view = viewOf(host)
        const roster = { count: 1, slots: [{ index: 0, id, sx: W / 2, sy: H / 2, spec: system, full: system, light: habitabilityLight(host.mass, null), pair: null }] } as unknown as SystemRoster
        markWorldsOver(roster, view as never, camera, state, SEED, new Map())
        const star = starReachPx(view, 0, zoom, SEED)
        beyond += star > starDiscs(view, 0, zoom, SEED).a + 1 ? 1 : 0
        for (const p of system.planets) {
          const at = planetAnchorInto({ x: 0, y: 0 }, 0, 0, zoom, p, 3)
          const far = Math.hypot(at.x, at.y)
          const px = drawnPlanetPx(system, p, zoom)
          const widest = Math.max(0, ...moonPathsPx(system, p, zoom, []))
          if (far < star + Math.max(px, widest)) {
            expect((roster.slots[0].over ?? 0) >> p.index & 1).toBe(1)
            moons += far >= star + px ? 1 : 0
          }
        }
      }
    }
    expect(beyond).toBeGreaterThan(20)
    expect(moons).toBeGreaterThan(0)
  })

  test('that becomes a giant swells into it', () => {
    let before = starDiscs(viewOf({ mass: 14, life: 0.8999 }), 0, 3, SEED, null).a
    for (let life = 0.9; life <= 1; life += 5e-4) {
      const now = starDiscs(viewOf({ mass: 14, flags: Flag.Giant, life }), 0, 3, SEED, null).a
      expect(Math.abs(now - before)).toBeLessThanOrEqual(0.5)
      before = now
    }
    expect(before).toBeGreaterThan(11)
    const far = (life: number, flags: number): number => starDiscs(viewOf({ mass: 14, flags, life }), 0, 0.5, SEED, null).a
    expect(Math.abs(far(0.9, Flag.Giant) - far(0.89, 0))).toBeLessThan(0.5)
  })

  test('swells the same inside its plates, on the map and close up', () => {
    const focus = { kind: 'star' as const, protostar: false, disc: null, mass: 14, giant: true, swarm: { pair: null } }
    let before = swarmBasePx(Kind.Star, 0, null)
    for (let life = 0.9; life <= 1; life += 5e-4) {
      const now = swarmBasePx(Kind.Star, Flag.Giant, null, life)
      expect(now - before).toBeGreaterThanOrEqual(0)
      expect(now - before).toBeLessThan(0.5)
      expect(selfTarget({ ...focus, life } as never).basePx).toBeCloseTo(now, 9)
      before = now
    }
    expect(before).toBe(GIANT_CORE_CAP_PX)
  })
})

describe('what a painted form hides', () => {
  const bodies = (kinds: { kind: number; flags?: number; age?: number }[]) => {
    const n = kinds.length
    const zero = new Array<number>(n).fill(0)
    return { count: n, id: kinds.map((_, k) => k + 1), sysId: zero.map(() => -1), kind: kinds.map((k) => k.kind), flags: kinds.map((k) => k.flags ?? 0), age: kinds.map((k) => k.age ?? 1e4), x: kinds.map((_, k) => k * 10), y: zero, vx: zero, vy: zero, radius: zero.map(() => 0.4), mass: zero.map(() => 14), life: zero, spin: zero, heat: zero, disk: zero, rot: zero, rotAge: zero, progenitor: zero }
  }

  test('only a quiet dead star yields, and what is not drawn is not picked', () => {
    const view = bodies([{ kind: Kind.NeutronStar }, { kind: Kind.NeutronStar, age: 0 }, { kind: Kind.WhiteDwarf }, { kind: Kind.Planet, flags: Flag.Rogue }])
    const camera = new Camera()
    camera.setView(W, H)
    camera.zoom = 4
    const hidden = new Set<number>()
    const yields = { modeOf: () => 0, hidesRemnant: () => true, hidesLost: () => true, standsBack: () => false } as unknown as MemberYield
    const swarms = { drawn: new Map(), draw: () => false, drew: () => false, of: () => 0 } as unknown as SwarmStars
    drawBodies(new Framebuffer(W, H), view as never, camera, { epoch: 'cosmos', time: 0, realTime: 0 } as SceneState, 1, 0, 1, SEED, [], new MapHoles(), yields, swarms, hidden)
    expect([...hidden]).toEqual([1, 3, 4])
    const picked = (seen: ReadonlySet<number>): number[] => view.x.map((x) => pickBody({ ...view, hidden: seen } as never, camera, camera.worldToScreenX(x), camera.worldToScreenY(0), SEED))
    expect(picked(new Set())).toEqual([0, 1, 2, 3])
    expect(picked(hidden)).toEqual([-1, 1, -1, -1])
  })
})

describe('one size for the disc, its ring, the pointer and the glass', () => {
  const hosts: Host[] = [
    { mass: 6 },
    { mass: 60 },
    { mass: 60, age: 2 },
    { mass: 14, flags: Flag.Giant, life: 0.9 },
    { mass: 14, flags: Flag.Giant, life: 1 },
    { mass: 21, pair: [1, 14, 7, 0.05] },
  ]

  test('at every zoom', () => {
    const camera = new Camera()
    camera.setView(W, H)
    const markers = new Markers({ seed: SEED, camera } as unknown as MarkersDeps)
    for (const host of hosts) {
      const view = viewOf(host)
      for (const zoom of [0.5, 3, 8, 30, 90, Z0, 3 * Z0]) {
        camera.zoom = zoom
        const reach = starReachPx(view, 0, zoom, SEED)
        expect(markers.bodyMarker(view, 0).px).toBe(reach)
        expect(pickBody(view, camera, W / 2 + reach + 2.9, H / 2, SEED)).toBe(0)
        expect(pickBody(view, camera, W / 2 + reach + 3.1, H / 2, SEED)).toBe(-1)
      }
    }
  })

  test('past Z0 too, whatever the zoom', () => {
    for (const [host, r0] of [[{ mass: 12 }, starBasePx(12)], [{ mass: 14, flags: Flag.Giant, life: 0.95 }, giantSizeAt(0.95, 14, Z0)]] as [Host, number][]) {
      for (let zoom = Z0 * 1.01; zoom < 8 * Z0; zoom *= 1.07) {
        const reach = starReachPx(viewOf(host), 0, zoom, SEED)
        expect(reach).toBeCloseTo(onScreen((r0 * zoom) / Z0, host.flags !== undefined), 9)
        if (host.flags === undefined && reach < 70) {
          const fb = drawn({ ...host, age: 500 }, zoom)
          let widest = 0
          for (let dx = 0; dx < W / 2 - 1 && fb.pixels[(H / 2 + 1) * W + W / 2 + dx] !== 0; dx++) {
            widest = dx
          }
          expect(Math.abs(widest + 0.5 - reach)).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  test('and it is the ball that is drawn', () => {
    for (const host of [{ mass: 6, age: 500 }, { mass: 60, age: 500 }, { mass: 14, flags: Flag.Giant, life: 0.9 }]) {
      for (const zoom of [3, 30, Z0]) {
        const reach = starReachPx(viewOf(host), 0, zoom, SEED)
        const fb = drawn(host, zoom)
        const ink = (dx: number): number => fb.pixels[(H / 2) * W + W / 2 + dx]
        expect(ink(Math.floor(reach) - 1)).not.toBe(0)
        expect(ink(Math.ceil(reach) + 9)).toBe(0)
      }
    }
  })

  test('reaches the glass of a people through the scene\'s input', () => {
    let asked = 0
    let given: ((index: number) => number) | undefined
    const civs = { scene: (input: { discAt?: (index: number) => number }) => void (given = input.discAt) }
    const camera = new Camera()
    const view = viewOf({ mass: 14, flags: Flag.Giant, life: 0.9 })
    const lookup = { discPx: (v: typeof view, index: number, zoom: number) => (asked++, starReachPx(v, index, zoom, SEED)) }
    const frame = { galaxies: { count: 0 } }
    civSceneOf(civs as never, { frame, epoch: 'cosmos', view, galaxiesImaged: [], realTime: 0, index: -1 } as never, camera, { view: true, still: false, lookup } as never)
    expect(given?.(0)).toBe(starReachPx(view, 0, camera.zoom, SEED))
    expect(asked).toBe(1)
  })
})

describe('a lost world', () => {
  test('is ringed and reached at the size it is drawn at', () => {
    const view = { ...viewOf({ mass: 1, flags: Flag.Rogue }), kind: [Kind.Planet], radius: [0.2] }
    for (const zoom of [3, 60, Z0, 4 * Z0]) {
      const px = bodyDiscPx(view as never, 0, zoom, SEED)
      expect(px).toBeCloseTo(lostWorldPx(view as never, 0, 7, SEED) * lodGrow(zoom), 9)
      const camera = new Camera()
      camera.setView(W, H)
      camera.zoom = zoom
      expect(pickBody(view as never, camera, W / 2 + px + 8, H / 2, SEED)).toBe(-1)
    }
  })

  test('off the screen draws nothing and keeps nothing, and a large one is painted without a sprite', () => {
    const kept: number[] = []
    const keep = SpriteBook.prototype.keep
    SpriteBook.prototype.keep = function (key, made) {
      kept.push(made.reach)
      return keep.call(this, key, made)
    }
    try {
      const fb = new Framebuffer(W, H)
      const light = { x: 1, y: 0 }
      drawRogue(fb, -900, 40, 'gas', 160, light)
      drawRogue(fb, 40, H + 700, 'rock', 3.3, light)
      expect([kept.length, fb.pixels.some((p) => p !== 0)]).toEqual([0, false])
      for (const grow of [1, 4, 40, 160]) {
        drawRogue(fb, W / 2, H / 2, 'ice', grow, light)
      }
      expect(fb.pixels.some((p) => p !== 0)).toBe(true)
      expect(kept.every((reach) => reach <= Math.ceil(SPRITE_MAX_PX))).toBe(true)
    } finally {
      SpriteBook.prototype.keep = keep
    }
  })

  test('is lit on the side its light comes from', () => {
    for (const grow of [2, 12]) {
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const fb = new Framebuffer(W, H)
        drawRogue(fb, W / 2, H / 2, 'ice', grow, { x, y })
        const at = Math.floor(2.5 * grow) - 1
        const ink = (s: number): number => fb.pixels[(H / 2 + s * y * at) * W + W / 2 + s * x * at]
        expect(ink(1)).not.toBe(ink(-1))
      }
    }
  })
})
