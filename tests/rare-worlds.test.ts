import { beforeEach, describe, expect, test } from 'bun:test'
import { Markers, type MarkersDeps } from '../src/app/markers'
import { CardPhase, type CardPhaseDeps } from '../src/app/phases/cardPhase'
import { RARE_KINDS } from '../src/app/rare/rareKinds'
import { sharedOrbitName } from '../src/app/rare/sharedOrbits'
import { coreWorldName, crumblingWorldName, puffWorldName, tailedWorldName } from '../src/app/rare/wornWorlds'
import { TickContext } from '../src/app/tickContext'
import { DiscStill, discStep } from '../src/render/birthDisc/discStill'
import { Camera } from '../src/render/camera'
import { Z0 } from '../src/render/closeup'
import { CloseRigs, buildCloseScene, drawCloseScene } from '../src/render/closeScene'
import { planetPlace } from '../src/render/craftPlaces'
import { BAYER4 } from '../src/render/dither'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { closeMoonPathsPx, moonPathsPx } from '../src/render/moonLayout'
import { pickTarget, pickWithClose, type PickView } from '../src/render/pick'
import { moonVisible } from '../src/render/planetGeometry'
import { planetAnchorInto } from '../src/render/planets'
import { drawSystemFront } from '../src/render/planetSystem'
import { drawnPlanetPx } from '../src/render/planetSize'
import { SceneRenderer } from '../src/render/scene'
import type { ActiveSystem, SceneState, SystemRoster } from '../src/render/sceneState'
import { setTwinkleStill, stepStarTime } from '../src/render/starTime'
import type { TagDisc } from '../src/render/systemTag'
import { drawTrojans } from '../src/render/trojans/trojanDraw'
import { SWARM_LOOK } from '../src/render/trojans/trojan.constants'
import type { BodyView } from '../src/render/view'
import { fillWears, wearOf } from '../src/render/worldWear/wearBook'
import { drawWearTail, drawWorn, tailTag, wearReachPx } from '../src/render/worldWear/wearDraw'
import { CORE_BALL, PEBBLE_INKS, PUFF_BALL, TAIL } from '../src/render/worldWear/wear.constants'
import { shownPlanetPx } from '../src/render/worldWear/wornSize'
import { HAND_ROW } from '../src/features/hand/frame'
import { Kind } from '../src/sim/bodies'
import { drawnOffsetInto, formsAt, MOON_XM_REF, planetStateFor, starSystemSeed, systemOfStar, type PlanetSpec, type SystemSpec } from '../src/systems'
import type { PairDisplay } from '../src/systems/pairDisplay'
import { withClimateStep } from '../src/systems/bombardment'
import { CRUMBLE, PUFF } from '../src/systems/rareWorlds.constants'
import { canWear, wornSize, worldWear, type WorldWear } from '../src/systems/rareWorlds'
import { starLight } from '../src/systems/star'
import { hasTrojans } from '../src/systems/trojans'
import type { PlanetCardLines } from '../src/ui/describePlanet'
import { trojanCard } from '../src/ui/trojanCard'
import { TROJAN_TEXT } from '../src/ui/trojanText.constants'
import { wornPlanet, wornWorldCard } from '../src/ui/wornWorldCard'
import { RARE_WORN, WORN_TEXT } from '../src/ui/wornWorldText.constants'
import type { FrameData } from '../src/worker/protocol'

const SEED = 1
const SUN = 12
const NOW = 9000
const NOBODY = { slots: [], count: 0 } as unknown as SystemRoster
const NONE: WorldWear = { air: 0, dust: 0, puff: 0, core: 0 }
type Key = keyof WorldWear
const KEYS: readonly Key[] = ['air', 'dust', 'puff', 'core']

interface Found {
  id: number
  system: SystemSpec
  planet: PlanetSpec
  age: number
  mass: number
}

function viewOf(rows: readonly { id: number; age: number; mass?: number; kind?: number }[]): BodyView {
  const col = (of: (row: (typeof rows)[number]) => number): Float64Array => Float64Array.from(rows, of)
  return {
    count: rows.length,
    id: col((r) => r.id),
    kind: col((r) => r.kind ?? Kind.Star),
    x: col(() => 0),
    y: col(() => 0),
    vx: col(() => 0),
    vy: col(() => 0),
    mass: col((r) => r.mass ?? SUN),
    age: col((r) => r.age),
    life: col(() => 1e6),
    radius: col(() => 0.001),
    flags: col(() => 0),
    sysId: col((r) => r.id),
    sysBornAt: col((r) => NOW - r.age),
    rogueIdx: col(() => 255),
  } as unknown as BodyView
}

/* A world of a real system that wears `key` in full, with no other in its system that wears anything. */
function wornBy(key: Key, mass: number, age: number, least = 0.9): Found {
  const { lum } = starLight(mass)
  for (let id = 1; id < 40000; id++) {
    const system = systemOfStar(SEED, id)
    const worn = system.planets.filter((p) => canWear(p) && KEYS.some((k) => worldWear(p, lum, age, age - formsAt(SEED, id, p))[k] > 0))
    if (worn.length === 1 && age > formsAt(SEED, id, worn[0]) && worldWear(worn[0], lum, age, age - formsAt(SEED, id, worn[0]))[key] >= least) {
      return { id, system, planet: worn[0], age, mass }
    }
  }
  throw new Error(`no ${key}`)
}
const WORN: Record<Key, Found> = { air: wornBy('air', SUN, 60), dust: wornBy('dust', SUN, 2000), puff: wornBy('puff', SUN, 80), core: wornBy('core', 1.5 * SUN, 2500, 0.8) }

let wall = 0
const read = (rows: Parameters<typeof viewOf>[0], time = NOW, seconds = 1): void => {
  wall += seconds
  fillWears(viewOf(rows), time, SEED, NOBODY, wall)
}
/* As a page that opens a universe for the first time. */
const reload = (rows: Parameters<typeof viewOf>[0]): void => {
  fillWears(viewOf([]), 0, SEED + 1, NOBODY, wall)
  read(rows)
}
const row = ({ id, age, mass }: Found): { id: number; age: number; mass: number } => ({ id, age, mass })

beforeEach(() => {
  setTwinkleStill(false)
  reload([])
})

describe('what a world wears, by its cause', () => {
  const near = { massEarth: 8, radiusEarth: 3, m0: 1.234 } as const
  const wearAt = (composition: PlanetSpec['composition'], x: number, starAge: number, more: Partial<PlanetSpec> = {}): WorldWear => worldWear({ composition, ...near, x, ...more }, 1, starAge, starAge)

  test('air streams off near a star and not far from it, more from a young star, more from a light world', () => {
    const rate = (x: number, age: number, massEarth = 8): number => wearAt('subNeptune', x, age, { massEarth }).air
    expect(rate(0.01, 60)).toBeGreaterThan(0.5)
    expect(rate(0.5, 60)).toBe(0)
    expect(rate(0.02, 30)).toBeGreaterThan(rate(0.02, 400))
    expect(rate(0.02, 60, 6)).toBeGreaterThan(rate(0.02, 60, 12))
  })

  test('rock boils off as dust only from a light world that is hot enough', () => {
    const dust = (x: number, massEarth: number): number => wearAt('rocky', x, 1000, { massEarth }).dust
    expect(dust(0.005, 0.05)).toBe(1)
    expect(dust(0.3, 0.05)).toBe(0)
    expect(dust(0.005, CRUMBLE.massEarth[1])).toBe(0)
  })

  test('a puff is light, young and not strongly heated, and one in six of those', () => {
    const puff = (more: Partial<PlanetSpec>, x = 0.5, age = 50): number => wearAt('subNeptune', x, age, { massEarth: 3, ...more }).puff
    const salts = Array.from({ length: 3000 }, (_, k) => 0.001 * (k + 1))
    const swollen = salts.filter((m0) => puff({ m0 }) > 0)
    expect(swollen.length / salts.length).toBeCloseTo(PUFF.share, 1)
    const m0 = swollen[0]
    expect(puff({ m0 })).toBe(1)
    expect(puff({ m0, massEarth: 6 })).toBe(0)
    expect(puff({ m0 }, 0.5, 200)).toBe(0)
    expect(puff({ m0 }, 0.02)).toBe(0)
  })

  test('a giant near its star is boiled to its core with time, the light one first, and one further out keeps its gas', () => {
    const core = (x: number, age: number, massEarth: number): number => wearAt('hotJupiter', x, age, { massEarth, radiusEarth: 12 }).core
    const near = [0.006, 0.008, 0.01, 0.012, 0.016, 0.02].map((x) => core(x, 2000, 300) - core(x, 500, 300))
    expect(Math.min(...near)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...near)).toBeGreaterThan(0.5)
    expect(core(0.008, 5000, 100)).toBeGreaterThan(0)
    expect(core(0.008, 5000, 100)).toBeGreaterThanOrEqual(core(0.008, 5000, 3000))
    expect(core(0.05, 5000, 300)).toBe(0)
  })

  test('nothing jumps: each share moves by small steps with age', () => {
    for (const { planet, mass } of Object.values(WORN)) {
      const { lum } = starLight(mass)
      let last = worldWear(planet, lum, 1, 1)
      for (let age = 2; age < 3000; age++) {
        const now = worldWear(planet, lum, age, age)
        for (const key of KEYS) {
          expect(Math.abs(now[key] - last[key])).toBeLessThan(0.06)
        }
        last = now
      }
    }
  })

  test('the card gives a puff its swollen size and a core what is left of it', () => {
    const giant = { massEarth: 350, radiusEarth: 13 }
    expect(wornSize(giant, NONE)).toEqual(giant)
    expect(wornSize({ massEarth: 3, radiusEarth: 2 }, { ...NONE, puff: 1 })).toEqual({ massEarth: 3, radiusEarth: 2 * PUFF.swell })
    const left = wornSize(giant, { ...NONE, core: 1 })
    expect(left.massEarth).toBeCloseTo(40, 6)
    expect(left.radiusEarth).toBeCloseTo(3.4, 6)
  })
})

describe('the book of worn worlds', () => {
  test('a world met for the first time shows it at once, after a reload too', () => {
    for (const key of KEYS) {
      reload([row(WORN[key])])
      const first = { ...wearOf(WORN[key].planet)! }
      expect(first[key]).toBeGreaterThan(0.7)
      read([row(WORN[key])])
      reload([row(WORN[key])])
      expect(wearOf(WORN[key].planet)).toEqual(first)
    }
  })

  test('what changes later comes and goes at a calm pace, and stands still with the wall clock', () => {
    const { planet } = WORN.puff
    reload([row(WORN.puff)])
    const full = wearOf(planet)!.puff
    const old = { ...row(WORN.puff), age: 700 }
    read([old], NOW, 0)
    expect(wearOf(planet)!.puff).toBe(full)
    read([old], NOW, 0.5)
    expect(wearOf(planet)!.puff).toBeCloseTo(full - 0.25, 6)
    read([old], NOW, 5)
    expect(wearOf(planet)).toBeNull()
  })

  test('a world met with nothing on eases in what it comes to wear', () => {
    const { planet, id } = WORN.dust
    const early = { ...row(WORN.dust), age: formsAt(SEED, id, planet) + 1 }
    const cold = { ...early, mass: 0.05 * SUN }
    reload([cold])
    expect(wearOf(planet)).toBeNull()
    read([row(WORN.dust)], NOW, 0)
    expect(wearOf(planet)?.dust ?? 0).toBe(0)
    read([row(WORN.dust)], NOW, 0.5)
    expect(wearOf(planet)!.dust).toBeCloseTo(0.25, 6)
    read([row(WORN.dust)], NOW, 9)
    expect(wearOf(planet)!.dust).toBeGreaterThan(0.7)
  })

  test("a step of the player's hand on its climate changes what it wears", () => {
    const age = 2000
    const after = (id: number, { index, m0 }: PlanetSpec, k: number): number => {
      const record = [id, HAND_ROW.record, 0, 0, withClimateStep(0, index, k), 0, -1, 0, 0]
      reload([{ id, age }])
      wall += 9
      fillWears({ ...viewOf([{ id, age }]), hand: Float64Array.from([1, 0, 0, 0, ...record]) } as BodyView, NOW, SEED, NOBODY, wall)
      return wearOf({ m0 })?.dust ?? 0
    }
    let most = 0
    for (let id = 1; id < 3000; id++) {
      for (const planet of systemOfStar(SEED, id).planets.filter(({ composition, massEarth, x }) => composition === 'rocky' && massEarth < 0.5 && x < 0.1)) {
        const [cool, kept, warm] = [-2, 0, 2].map((k) => after(id, planet, k))
        expect(cool).toBeLessThanOrEqual(kept)
        expect(kept).toBeLessThanOrEqual(warm)
        most = Math.max(most, warm - cool)
      }
    }
    expect(most).toBeGreaterThan(0.1)
  })

  test('with its star dead only a core is left', () => {
    for (const [key, left] of [['air', false], ['core', true]] as const) {
      reload([row(WORN[key])])
      const dead = { ...row(WORN[key]), kind: Kind.WhiteDwarf }
      read([dead], NOW, 9)
      read([dead], NOW, 9)
      expect((wearOf(WORN[key].planet)?.[key] ?? 0) > 0).toBe(left)
      expect(wearOf(WORN[key].planet)?.air ?? 0).toBe(0)
    }
  })

  test('another universe starts with an empty one', () => {
    read([row(WORN.dust)])
    expect(wearOf(WORN.dust.planet)).not.toBeNull()
    fillWears(viewOf([]), NOW, SEED + 1, NOBODY, wall)
    expect(wearOf(WORN.dust.planet)).toBeNull()
  })
})

describe('one size of a worn world for all who ask', () => {
  const zooms = [60, 120, 225, 400, 700]
  /* A puffed world with moons. */
  const mooned = ((): Found => {
    const { lum } = starLight(SUN)
    for (let id = 1; ; id++) {
      const system = systemOfStar(SEED, id)
      const planet = system.planets.find((p) => p.moons.length > 0 && worldWear(p, lum, 80, 80 - formsAt(SEED, id, p)).puff > 0.9)
      if (planet !== undefined) {
        return { id, system, planet, age: 80, mass: SUN }
      }
    }
  })()

  test('it is that of the ball that is drawn, and the globe without one', () => {
    for (const key of KEYS) {
      const { system, planet } = WORN[key]
      reload([row(WORN[key])])
      const wear = wearOf(planet)!
      const r = drawnPlanetPx(system, planet, 700)
      const shown = shownPlanetPx(system, planet, 700)
      const drawn: number[] = []
      drawWorn(new Framebuffer(4, 4), planet, { ...wear, puff: Math.min(wear.puff, 0.2), core: Math.min(wear.core, 0.4) }, 2, 2, r, { x: 1, y: 0 }, 1, (size) => drawn.push(size))
      expect(drawn).toEqual([key === 'core' ? r * (1 - CORE_BALL.shrinks * 0.4) : r])
      expect(shown).toBeCloseTo(key === 'puff' ? r * (1 + PUFF_BALL.grows * wear.puff) : key === 'core' ? r * (1 - CORE_BALL.shrinks * wear.core) : r, 9)
      reload([])
      expect(shownPlanetPx(system, planet, 700)).toBe(r)
    }
  })

  test('swollen air has no moon inside and hides none, on the map and in the close-up', () => {
    const { lum } = starLight(SUN)
    let met = 0
    for (let id = 1; met < 12; id++) {
      const system = systemOfStar(SEED, id)
      const planet = system.planets.find((p) => p.moons.length > 0 && worldWear(p, lum, 80, 80 - formsAt(SEED, id, p)).puff > 0.9)
      if (planet === undefined) {
        continue
      }
      reload([])
      const before = zooms.map((zoom) => moonPathsPx(system, planet, zoom, []))
      reload([{ id, age: 80 }])
      zooms.forEach((zoom, k) => {
        const r = drawnPlanetPx(system, planet, zoom)
        const ball = shownPlanetPx(system, planet, zoom)
        expect(ball).toBeGreaterThan(1.3 * r)
        const paths = moonPathsPx(system, planet, zoom, [])
        before[k].forEach((path, j) => expect(moonVisible(path, r) && !moonVisible(paths[j], ball)).toBe(false))
        met += before[k].some((path) => moonVisible(path, r) && path < ball) ? 1 : 0
      })
      const [under, at, over] = [Z0 - 1, Z0, Z0 + 1].map((zoom) => moonPathsPx(system, planet, zoom, [])[0] / zoom)
      expect([under / at, over / at, closeMoonPathsPx(system, planet, [])[0] / Z0 / at].map((v) => Math.abs(v - 1) < 0.01)).toEqual([true, true, true])
    }
  })

  test('a giant stripped to its core keeps its moons where they were', () => {
    const { system, planet } = WORN.core
    const moons = systemOfStar(SEED, mooned.id).planets.find((p) => p === mooned.planet)!.moons
    const giant = { ...planet, moons }
    const whole = { ...system, planets: system.planets.map((p) => (p === planet ? giant : p)) }
    reload([])
    const before = zooms.map((zoom) => moonPathsPx(whole, giant, zoom, []))
    reload([row(WORN.core)])
    expect(zooms.map((zoom) => moonPathsPx(whole, giant, zoom, []))).toEqual(before)
  })

  test('past Z0 the moons of swollen air keep their places in the world, however near the view comes', () => {
    const { id, system, planet, age, mass } = mooned
    reload([{ id, age, mass }])
    const paths = [Z0 + 1, 3 * Z0, 10 * Z0].map((zoom) => moonPathsPx(system, planet, zoom, []).map((path) => Number((path / zoom).toFixed(9))))
    expect(paths).toEqual([paths[0], paths[0], paths[0]])
  })

  test('the mark of the chosen world goes round the ball', () => {
    for (const key of ['puff', 'core'] as const) {
      const { id, system, planet, age, mass } = WORN[key]
      reload([row(WORN[key])])
      const camera = new Camera()
      camera.setView(600, 600)
      camera.zoom = 700
      const markers = new Markers({ seed: SEED, camera, lookup: { hostSpecOf: () => system }, intake: { drawn: null }, selectGas: () => false, shownClose: () => null } as unknown as MarkersDeps)
      const { marker } = markers.planetMarker(viewOf([{ id, age, mass }]), 0, id, planet.index, 0)
      expect(marker.px).toBe(shownPlanetPx(system, planet, 700))
      expect(marker.px).not.toBe(drawnPlanetPx(system, planet, 700))
    }
  })

  test('craft leave from the edge of the ball, on the map and in the close-up', () => {
    for (const key of ['puff', 'core'] as const) {
      const { id, system, planet } = WORN[key]
      reload([row(WORN[key])])
      const sys = { id, sx: 300, sy: 300, full: system } as ActiveSystem
      const r = drawnPlanetPx(system, planet, 700)
      const close = { starId: id, actors: [{ planetIndex: planet.index, moonIndex: null, sx: 10, sy: 20, r, wear: wearOf(planet) }] }
      const ball = shownPlanetPx(system, planet, 700)
      expect(planetPlace({} as SceneState, sys, planet, 700, 0).r).toBe(ball)
      expect(planetPlace({ close } as unknown as SceneState, sys, planet, 700, 0)).toEqual({ x: 10, y: 20, r: ball })
      expect(ball).not.toBe(r)
    }
  })

  test('a moon the giant hid comes into sight round its core, on the map and in the close-up, chosen or beside the chosen one', () => {
    const { id, system, planet, mass } = WORN.core
    const zoom = 3000
    const r = drawnPlanetPx(system, planet, zoom)
    /* Its path, laid out at Z0, lies just under the edge of the giant that was. */
    const laid = (drawnPlanetPx(system, planet, Z0) * zoom) / Z0
    const giant = { ...planet, moons: [{ ...mooned.planet.moons[0], xm: (0.97 * r * MOON_XM_REF) / (8 * laid) }] }
    const beside = { ...planet, index: system.planets.length, x: planet.x * 40, m0: 0.777, moons: [] }
    const spec = { ...system, planets: [...system.planets.map((p) => (p === planet ? giant : p)), beside] }
    /* The map with the moon a little further on: another picture when it is seen there, the same when it is hidden. */
    const moves = (m0: number): boolean => mapped(m0) !== mapped(m0 + 0.5)
    const mapped = (m0: number): string => {
      const fb = new Framebuffer(200, 200)
      const at = planetAnchorInto({ x: 0, y: 0 }, 0, 0, zoom, giant, 0)
      drawSystemFront(fb, 100 - at.x, 100 - at.y, zoom, { ...spec, planets: [{ ...giant, moons: [{ ...giant.moons[0], m0 }] }] }, starLight(mass), 0, 1, { gapSpec: spec, emissive: false, names: null, discs: null, visibility: null })
      return fb.pixels.join()
    }
    const close = (planetIndex: number): number | undefined => {
      const slots = { mask: 0, cut: 0, forming: 0 }
      const scene = buildCloseScene(new CloseRigs(), { starId: id, spec, starSeed: starSystemSeed(SEED, id), planetIndex, moonIndex: -1, mass, zoom, time: 0, viewW: 1e6, viewH: 1e6, slots } as never)!
      return scene.actors.find((a) => a.planetIndex === giant.index && a.moonIndex === 0)?.alpha
    }
    const seen = (): unknown[] => [moves(1), moves(4), close(giant.index), close(beside.index)]
    expect(moonPathsPx(spec, giant, zoom, [])[0] / r).toBeCloseTo(0.97, 2)
    reload([])
    expect(seen()).toEqual([false, false, 0, 0])
    reload([row(WORN.core)])
    expect(seen()).toEqual([true, true, 1, 1])
  })

  test('the pointer hits the whole ball, on the map and in the close-up, and no more of a bare core', () => {
    for (const [key, out] of [['puff', 1.3], ['core', 0.95]] as const) {
      const { id, planet, system, age, mass } = WORN[key]
      const camera = new Camera()
      camera.setView(600, 600)
      camera.zoom = 6000
      const at = planetAnchorInto({ x: 0, y: 0 }, 0, 0, 1, planet, 0)
      camera.x = at.x
      camera.y = at.y
      const map = viewOf([{ id, age, mass }]) as unknown as PickView
      const r = drawnPlanetPx(system, planet, camera.zoom)
      const wearing = (worn: boolean): unknown[] => {
        reload(worn ? [row(WORN[key])] : [])
        const actor = { planetIndex: planet.index, moonIndex: null, sx: 300, sy: 300, r, layer: 2, wear: wearOf(planet) }
        return [pickTarget(map, camera, 300, 300 + out * r, 0, SEED), pickWithClose(map, camera, 300, 300 + out * r, 0, SEED, false, { starId: id, planetIndex: planet.index, actors: [actor] })]
      }
      const hit = expect.objectContaining({ kind: 'planet', planetIndex: planet.index })
      expect(wearing(true)).toEqual(key === 'puff' ? [hit, hit] : [expect.not.objectContaining({ kind: 'planet' }), expect.not.objectContaining({ kind: 'planet' })])
      expect(wearing(false)).toEqual(key === 'puff' ? [null, null] : [hit, hit])
    }
  })
})

describe('worn worlds in the whole scene', () => {
  const [W, H] = [300, 220]
  const shot = (found: Found, zoom: number, worn: boolean, wallS = 1): Uint8Array => {
    const { id, system, planet, mass } = found
    const camera = new Camera()
    camera.setView(W, H)
    camera.zoom = zoom
    const at = planetAnchorInto({ x: 0, y: 0 }, 0, 0, 1, planet, 0)
    camera.x = at.x
    camera.y = at.y
    const scene = new SceneRenderer(W, H, SEED)
    /* The same frame with nothing worn: the book is told of no star's light by a world's time that is not known. */
    reload([])
    const view = viewOf([{ id, age: found.age, mass }])
    scene.draw(view, camera, { epoch: 'cosmos', time: 0, realTime: wallS, simTime: worn ? NOW : undefined, systemTime: 0, showDarkMatter: false })
    expect(system.planets).toContain(planet)
    return scene.fb.pixels.slice()
  }
  const changed = (a: Uint8Array, b: Uint8Array): number[] => [...a.keys()].filter((at) => a[at] !== b[at])

  test('each shows: a tail behind the world, away from its star, and the balls in place of the globe', () => {
    for (const key of KEYS) {
      const found = WORN[key]
      const zoom = 380
      const marks = changed(shot(found, zoom, true), shot(found, zoom, false))
      const r = drawnPlanetPx(found.system, found.planet, zoom)
      expect(marks.length).toBeGreaterThan(r * r)
      if (key !== 'puff') {
        const at = planetAnchorInto({ x: 0, y: 0 }, 0, 0, 1, found.planet, 0)
        const far = Math.hypot(at.x, at.y)
        const out = marks.map((p) => ((p % W) - W / 2) * (at.x / far) + (Math.floor(p / W) - H / 2) * (at.y / far))
        expect(out.filter((s) => s > r).length).toBeGreaterThan(4 * out.filter((s) => s < -r).length)
      }
    }
  })

  test('its inks are its own: gas, dust, puffed air', () => {
    const inks = (key: Key): Set<number> => {
      const worn = shot(WORN[key], 380, true)
      return new Set(changed(worn, shot(WORN[key], 380, false)).map((at) => worn[at]))
    }
    expect(inks('air').has(C.violet)).toBe(true)
    expect(inks('dust').has(C.rockyDust)).toBe(true)
    expect(inks('dust').has(C.violet)).toBe(false)
    expect(inks('puff').has(C.orchid)).toBe(true)
    expect(inks('core').has(C.steel) && !inks('core').has(C.orchid)).toBe(true)
  })
})

describe('a tail', () => {
  const planet = { m0: 0.4321 }
  const wear: WorldWear = { ...NONE, air: 1 }
  const paint = (star: { x: number; y: number }, time?: number, alpha = 1, r = 12): Framebuffer => {
    const fb = new Framebuffer(400, 400)
    fb.clear(C.void)
    drawWearTail(fb, planet, wear, 200, 200, r, star, alpha, time)
    return fb
  }
  const inked = (fb: Framebuffer): [number, number][] => [...fb.pixels.keys()].filter((at) => fb.pixels[at] !== C.void).map((at) => [(at % 400) - 200, Math.floor(at / 400) - 200])

  test('points away from its star, whichever way that is, within its reach', () => {
    for (let k = 0; k < 8; k++) {
      const star = { x: Math.cos(k), y: Math.sin(k) }
      const points = inked(paint(star, 0))
      const mean = points.reduce((sum, [x, y]) => sum - x * star.x - y * star.y, 0) / points.length
      expect(mean).toBeGreaterThan(24)
      expect(Math.max(...points.map(([x, y]) => Math.hypot(x, y)))).toBeLessThan(wearReachPx(wear, 12) + 12)
    }
    expect(wearReachPx(wear, 12)).toBe(12 * TAIL.air.long)
  })

  test('drifts with the stars and stands still under pause and reduced motion', () => {
    const at = (world: number, realTime: number): string => {
      stepStarTime(world, realTime)
      return paint({ x: 1, y: 0 }).pixels.join()
    }
    stepStarTime(undefined, 0)
    const one = at(1, 100)
    const two = at(2, 101)
    expect(two).not.toBe(one)
    expect(at(2, 105)).toBe(two)
    setTwinkleStill(true)
    const still = at(3, 106)
    expect(at(4, 120)).toBe(still)
    setTwinkleStill(false)
    stepStarTime(undefined, 0)
  })

  test('of dust carries lumps, and one of gas does not', () => {
    const lumps = (kind: 'air' | 'dust'): number => {
      const fb = new Framebuffer(400, 400)
      fb.clear(C.void)
      drawWearTail(fb, planet, { ...NONE, [kind]: 1 }, 200, 200, 12, { x: 1, y: 0 }, 1, 0)
      return fb.pixels.filter((ink) => (PEBBLE_INKS as readonly number[]).includes(ink) && !(TAIL.dust.inks as readonly number[]).includes(ink)).length
    }
    expect(lumps('dust')).toBeGreaterThan(5)
    expect(lumps('air')).toBe(0)
  })

  test('a tail alone keeps its world drawn while the globe is off the view, and names stand clear of it', () => {
    const { system, planet: world, id, age, mass } = WORN.air
    reload([{ id, age, mass }])
    const zoom = 1500
    const at = planetAnchorInto({ x: 0, y: 0 }, 0, 0, zoom, world, 0)
    const far = Math.hypot(at.x, at.y)
    const r = drawnPlanetPx(system, world, zoom)
    const [w, h] = [120, 120]
    /* The view is put where only the tail lies: 2.5 of the world's radii beyond it. */
    const centre = { x: 60 - at.x * (1 + (2.5 * r + 60) / far), y: 60 - at.y * (1 + (2.5 * r + 60) / far) }
    const discs: TagDisc[] = []
    const fb = new Framebuffer(w, h)
    fb.clear(C.void)
    const alone = { ...system, planets: [world] }
    drawSystemFront(fb, centre.x, centre.y, zoom, alone, starLight(mass), 0, 1, { gapSpec: system, twinkle: 0, emissive: false, names: null, discs, visibility: null } as never)
    expect(fb.pixels.some((ink) => ink !== C.void)).toBe(true)
    expect(discs.some((disc) => Math.hypot(disc.x - centre.x, disc.y - centre.y) > far + r)).toBe(true)
  })

  test('is laid by all sixteen places of the grid, each inking more than the one before it, in a small one and in a large', () => {
    for (const r of [30, 60]) {
      const inks: number[] = Array(16).fill(0)
      for (const [x, y] of inked(paint({ x: 0.6, y: 0.8 }, 0, 0.5, r))) {
        inks[(y & 3) * 4 + (x & 3)]++
      }
      const inOrder = [...inks.keys()].sort((a, b) => BAYER4[a] - BAYER4[b]).map((place) => inks[place])
      expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b))
      expect(inOrder[0]).toBeGreaterThan(0)
    }
  })

  test('fades in with the view and keeps names off its bright part', () => {
    expect(inked(paint({ x: 1, y: 0 }, 0, 0.3)).length).toBeLessThan(inked(paint({ x: 1, y: 0 }, 0)).length)
    const discs: { x: number; y: number; r: number }[] = []
    tailTag(discs, wear, 100, 100, 6, { x: 1, y: 0 })
    expect(discs).toHaveLength(1)
    expect(discs[0].x).toBeLessThan(100 - 6)
    tailTag(discs, { ...NONE, puff: 1 }, 100, 100, 6, { x: 1, y: 0 })
    expect(discs).toHaveLength(1)
  })
})

describe('a worn world up close', () => {
  const shot = (found: Found, worn: boolean): Framebuffer => {
    reload(worn ? [row(found)] : [])
    const scene = buildCloseScene(new CloseRigs(), { starId: found.id, spec: found.system, starSeed: starSystemSeed(SEED, found.id), planetIndex: found.planet.index, moonIndex: -1, mass: found.mass, zoom: 4000, time: 0, viewW: 300, viewH: 220 })!
    const fb = new Framebuffer(300, 220)
    fb.clear(C.void)
    drawCloseScene(fb, scene, 1)
    return fb
  }

  test('shows its tail beside it and its new ball in place of its globe', () => {
    for (const key of KEYS) {
      const { system, planet } = WORN[key]
      const [worn, plain] = [shot(WORN[key], true).pixels, shot(WORN[key], false).pixels]
      const r = drawnPlanetPx(system, planet, 4000)
      let [inside, beside] = [0, 0]
      worn.forEach((ink, at) => {
        if (ink !== plain[at]) {
          Math.hypot((at % 300) - 150, Math.floor(at / 300) - 110) < r * 0.8 ? inside++ : beside++
        }
      })
      expect(key === 'puff' ? inside : beside).toBeGreaterThan(r * r * 0.5)
      if (key === 'core') {
        expect(inside).toBeGreaterThan(r * r * 0.5)
      }
    }
  })
})

describe('a worn world in a picture of its own', () => {
  test('is drawn smaller beside its tail, in new inks, and its kept picture goes by another number', () => {
    const still = new DiscStill()
    const drawn = (key: Key, worn: boolean): { r: number; pixels: string; step: number } => {
      reload(worn ? [row(WORN[key])] : [])
      const fb = new Framebuffer(64, 64)
      fb.clear(C.void)
      let r = 0
      still.draw(fb, WORN[key].planet, 26, { x: -1, y: 0 }, (size) => (r = size))
      return { r, pixels: fb.pixels.join(), step: discStep(WORN[key].planet) }
    }
    for (const key of KEYS) {
      const [plain, worn] = [drawn(key, false), drawn(key, true)]
      expect(plain).toMatchObject({ r: 26, step: -1 })
      expect(worn.pixels).not.toBe(plain.pixels)
      expect(worn.step).toBeGreaterThanOrEqual(0)
    }
    expect(drawn('air', true).r).toBeLessThan(16)
  })
})

describe('swarms that share a giant\'s orbit', () => {
  const giant = { composition: 'gasGiant', massEarth: 300, e: 0.05 } as const
  const salts = Array.from({ length: 2000 }, (_, k) => 0.0031 * (k + 1))
  const withSwarms = salts.find((m0) => hasTrojans({ ...giant, m0 }, SUN))!

  test('a wide giant has none', () => {
    expect(hasTrojans({ ...giant, m0: withSwarms, wide: false }, SUN)).toBe(true)
    expect(hasTrojans({ ...giant, m0: withSwarms, wide: true }, SUN)).toBe(false)
  })

  test('need a round orbit, a giant, and a star 25 times as heavy: a big giant of a brown dwarf has none', () => {
    const has = (more: Partial<PlanetSpec>, mass = SUN): boolean => hasTrojans({ ...giant, m0: withSwarms, ...more }, mass)
    expect(has({})).toBe(true)
    expect(has({ e: 0.3 })).toBe(false)
    expect(has({ composition: 'rocky' })).toBe(false)
    expect(has({ composition: 'hotJupiter' })).toBe(false)
    expect(has({ massEarth: 3000 })).toBe(true)
    expect(has({ massEarth: 3000 }, 0.05 * SUN)).toBe(false)
    const share = salts.filter((m0) => hasTrojans({ ...giant, m0 }, SUN)).length / salts.length
    expect(share).toBeGreaterThan(0.35)
    expect(share).toBeLessThan(0.45)
  })

  const planet = { ...giant, name: 'A b', index: 0, x: 1.6, omega: 0.7, m0: withSwarms, period: 600, radiusEarth: 11, wet: false, moons: [] } as unknown as PlanetSpec
  const system: SystemSpec = { designation: 'A', planets: [planet], belts: [] }
  const rocks = (t: number, mass = SUN, alpha = 1): Framebuffer => {
    const fb = new Framebuffer(400, 400)
    fb.clear(C.void)
    drawTrojans(fb, 200, 200, 400, system, system, mass, t, alpha, null)
    return fb
  }
  const bearings = (fb: Framebuffer, t: number): number[] => {
    const at = drawnOffsetInto({ dx: 0, dy: 0 }, planet.x, planet.e, planet.omega, planet.m0, planet.period, t)
    const own = Math.atan2(at.dy, at.dx)
    return [...fb.pixels.keys()].filter((p) => fb.pixels[p] !== C.void).map((p) => {
      const way = Math.atan2(Math.floor(p / 400) - 200, (p % 400) - 200) - own
      return Math.atan2(Math.sin(way), Math.cos(way))
    })
  }

  test('one runs a sixth of a turn ahead and one behind, all the way round, with nothing by the giant', () => {
    for (const t of [0, 100, 250, 480]) {
      const ways = bearings(rocks(t), t)
      for (const side of [1, -1]) {
        const mine = ways.filter((way) => way * side > 0)
        expect(mine.length).toBeGreaterThan(60)
        expect(Math.abs(mine.reduce((sum, way) => sum + way * side, 0) / mine.length - Math.PI / 3)).toBeLessThan(0.25)
      }
      expect(Math.min(...ways.map(Math.abs))).toBeGreaterThan(0.5)
    }
  })

  test('are the same each time, dim in their own inks, and fade in', () => {
    expect(rocks(40).pixels.join()).toBe(rocks(40).pixels.join())
    expect([...new Set(rocks(40).pixels)].filter((ink) => ink !== C.void).every((ink) => Object.values(SWARM_LOOK).includes(ink as never))).toBe(true)
    expect(bearings(rocks(40, SUN, 0.4), 40).length).toBeLessThan(bearings(rocks(40), 40).length * 0.7)
    expect(bearings(rocks(40, 0.01), 40)).toHaveLength(0)
  })

  test('go with a giant its pair cannot keep', () => {
    const drawn = (regime: string, a0: number): number => {
      const fb = new Framebuffer(400, 400)
      fb.clear(C.void)
      drawTrojans(fb, 200, 200, 400, system, system, SUN, 0, 1, { a0, e: 0, regime } as unknown as PairDisplay)
      return bearings(fb, 0).length
    }
    expect(drawn('close', 0.05)).toBeGreaterThan(60)
    expect(drawn('close', 1.5)).toBe(0)
  })

  test('are no belt: the system the sim counts by is left as it is', () => {
    rocks(0)
    expect(system.belts).toHaveLength(0)
  })

  test('the scene draws them, on the orbit of the giant of a real system', () => {
    let id = 0
    let real: PlanetSpec | undefined
    while (real === undefined) {
      id++
      real = systemOfStar(SEED, id).planets.find((p) => !p.wide && hasTrojans(p, SUN))
    }
    const camera = new Camera()
    camera.setView(300, 300)
    camera.zoom = 200
    const count = (mass: number): number => {
      const scene = new SceneRenderer(300, 300, SEED)
      scene.draw(viewOf([{ id, age: 5000, mass }]), camera, { epoch: 'cosmos', time: 0, realTime: 1, simTime: NOW, systemTime: 0, showDarkMatter: false })
      return scene.fb.pixels.filter((ink) => ink === SWARM_LOOK.lit).length
    }
    expect(count(SUN)).toBeGreaterThan(count(real.massEarth / 332946 * SUN * 20) + 20)
  })

  test('the card tells of them, and leaves another rare thing its line', () => {
    const lines = { cls: 'Gas giant' } as PlanetCardLines
    trojanCard(lines, planet, SUN)
    expect(lines.mark).toEqual({ story: TROJAN_TEXT.story, note: TROJAN_TEXT.note })
    const young = { cls: 'Gas giant', mark: { story: 'Disc' } } as unknown as PlanetCardLines
    trojanCard(young, planet, SUN)
    expect(young.mark).toEqual({ story: 'Disc', note: TROJAN_TEXT.note })
    const none = { cls: 'Gas giant' } as PlanetCardLines
    trojanCard(none, { ...planet, e: 0.3 }, SUN)
    expect(none.mark).toBeUndefined()
    expect([sharedOrbitName(planet, SUN), sharedOrbitName(planet, 0.01)]).toEqual([TROJAN_TEXT.name, null])
  })
})

describe('the words of a worn world', () => {
  const cardOf = (key: Key, starAge = 60): PlanetCardLines => {
    reload([row(WORN[key])])
    const lines = { cls: 'World' } as PlanetCardLines
    wornWorldCard(lines, WORN[key].planet, starAge)
    return lines
  }

  test('name it and give the cause in one line', () => {
    expect(cardOf('air')).toMatchObject({ mark: { story: WORN_TEXT.air.story, note: WORN_TEXT.air.young } })
    expect(cardOf('air', 900).mark?.note).toBe(WORN_TEXT.air.near)
    expect(cardOf('dust')).toMatchObject({ cls: WORN_TEXT.dust.name, mark: { story: WORN_TEXT.dust.story } })
    expect(cardOf('puff')).toMatchObject({ cls: WORN_TEXT.puff.name, mark: { story: WORN_TEXT.puff.story } })
    expect(cardOf('core')).toMatchObject({ cls: WORN_TEXT.core.name, mark: { story: WORN_TEXT.core.story } })
    for (const { story } of Object.values(WORN_TEXT)) {
      expect(story.length).toBeLessThan(40)
    }
  })

  test('are on the card that is shown, with the size that is drawn', () => {
    const anything = (over: Record<string, unknown> = {}): unknown => {
      const self: unknown = new Proxy(() => self, {
        get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === Symbol.iterator ? [][Symbol.iterator] : key in over ? over[key as string] : self),
      })
      return self
    }
    const shown = (host: { id: number; system: SystemSpec; planet: PlanetSpec; age: number; mass: number }): PlanetCardLines => {
      let lines: PlanetCardLines | null = null
      const card = anything({ showPlanet: (said: PlanetCardLines) => (lines = said), renaming: false })
      const lookup = anything({ hostSpecOf: () => host.system, lightMassOf: () => host.mass, comets: () => undefined, worldStateOf: () => planetStateFor(host.planet, starLight(host.mass)), hostLightOf: () => starLight(host.mass), hostLookOf: () => ({}), siblingStrip: () => undefined, impactNoteOf: () => undefined, lifeCardOf: () => ({ story: '' }), lifeFactsOf: () => ({}) })
      const phase = new CardPhase({
        params: { seed: SEED }, camera: {}, scene: {}, cam: anything(), selection: { id: host.id }, card, savedBook: anything(), naming: anything({ namingOf: () => undefined, namingOfSubject: () => undefined }), galaxyWatch: anything({ heartTitle: () => null, sel: null }), rogueCauses: anything(), settingsUi: {},
        selector: { planet: { index: host.planet.index, moon: null }, sun: null, sunChosen: false }, lookup, markers: anything(), closeUp: anything({ closeShown: () => false, city: null }), fateEnd: { ended: false }, ended: anything(), civPage: anything({ cardFor: () => ({ view: null }), trafficFor: () => null }), speed: { paused: false }, hand: anything(), worldViews: anything(),
      } as unknown as CardPhaseDeps)
      const c = new TickContext()
      c.index = 0
      phase.show(c, { ...viewOf([host]), time: NOW, epochTime: 0 } as unknown as FrameData)
      return lines!
    }
    reload([row(WORN.puff)])
    const puff = shown(WORN.puff)
    expect(puff.mark?.story).toBe(WORN_TEXT.puff.story)
    reload([])
    expect(puff.radius).not.toBe(shown(WORN.puff).radius)
    expect(shown(WORN.puff).mark).toBeUndefined()
    let id = 0
    let giant: PlanetSpec | undefined
    while (giant === undefined) {
      giant = systemOfStar(SEED, ++id).planets.find((p) => hasTrojans(p, SUN))
    }
    expect(shown({ id, system: systemOfStar(SEED, id), planet: giant, age: 5000, mass: SUN }).mark?.story).toBe(TROJAN_TEXT.story)
  })

  test('its size on the card is what is drawn, and a plain world is left alone', () => {
    reload([row(WORN.puff)])
    expect(wornPlanet(WORN.puff.planet).radiusEarth).toBeGreaterThan(WORN.puff.planet.radiusEarth * 2)
    expect(wornPlanet(WORN.air.planet)).toBe(WORN.air.planet)
    const lines = { cls: 'World' } as PlanetCardLines
    wornWorldCard(lines, WORN.air.planet, 60)
    expect([lines.cls, lines.mark]).toEqual(['World', undefined])
  })

  test('the rare list knows each by its name, and no other world', () => {
    const names = { air: tailedWorldName, dust: crumblingWorldName, puff: puffWorldName, core: coreWorldName }
    for (const key of KEYS) {
      reload([row(WORN[key])])
      expect(names[key](WORN[key].planet)).toBe(RARE_WORN[key])
      for (const other of KEYS.filter((k) => k !== key)) {
        expect(names[other](WORN[key].planet)).toBeNull()
      }
    }
    expect(RARE_KINDS.map(({ kind }) => kind)).toEqual(expect.arrayContaining(['tailed', 'crumbling', 'puff', 'core']))
  })
})
