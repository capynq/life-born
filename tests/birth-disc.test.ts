import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { discLoneName, listedGiantDisc, listedLoneDisc } from '../src/app/rare/birthDiscs'
import { BAND_INK } from '../src/render/birthDisc/disc.constants'
import { beginDiscs, drawBirthDisc, KeptDisc } from '../src/render/birthDisc/discDraw'
import { discRatioAt } from '../src/render/birthDisc/discEdges'
import { onPlace } from '../src/render/birthDisc/discHit'
import { DiscStill } from '../src/render/birthDisc/discStill'
import { discOf, discSize, discStands, fillDiscs, ringOut } from '../src/render/birthDisc/discBook'
import { discPlaceOf, discReachPx, discRoom, ringShareOf } from '../src/render/birthDisc/discPlace'
import { stageOf } from '../src/render/birthDisc/discStage'
import { finenessOf, newTable, tableInto } from '../src/render/birthDisc/discTable'
import { DISC_ROOM, DISC_ROOM_SHARED, GAPS_MOST, MOONS_OPEN_UNTIL } from '../src/render/birthDisc/disc.constants'
import { fillLoneDiscs, framedWithDisc, loneDiscOf, loneRingShare } from '../src/render/birthDisc/loneBook'
import { loneSeenPx } from '../src/render/birthDisc/loneDraw'
import { warmthAt } from '../src/render/birthDisc/ownWarmth'
import { moonPathsPx } from '../src/render/moonLayout'
import { moonInFront, pickMoonPlane, planeOf } from '../src/render/moonPlane'
import { Camera } from '../src/render/camera'
import { onDisc as hidesCraft } from '../src/render/craftDiscs'
import { drawBodies } from '../src/render/sceneBodies'
import { MapHoles } from '../src/render/sceneHoles'
import { MemberYield } from '../src/render/memberYield'
import { placeDiscs } from '../src/render/craftLane'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { pickTarget, pickWithClose, type PickView } from '../src/render/pick'
import { planetAnchorInto } from '../src/render/planets'
import { drawnPlanetPx } from '../src/render/planetSize'
import { SceneRenderer } from '../src/render/scene'
import type { BodyView } from '../src/render/view'
import { ringSpecFor } from '../src/surface/rings'
import { Flag, Kind } from '../src/sim/bodies'
import { drawnOrbitRadius, formsAt, systemOfStar, type PlanetSpec, type SystemSpec } from '../src/systems'
import { DISC_HILL_SHARE, DISC_LASTS_S, DISC_LASTS_WIDE_S } from '../src/systems/birthDisc.constants'
import { starLight } from '../src/systems/star'
import { bornWithDisc, discAgeOf, discLastsS, discPart, discReachAU, dwarfDiscPart, hillRadiusAU } from '../src/systems/birthDisc'
import { NEVER_SHIFT } from '../src/systems/formation'
import { pairAt, pairKeepsPlanet } from '../src/systems/pairDisplay'
import { birthDiscCard, loneDiscLines } from '../src/ui/birthDiscCard'
import { DISC_TEXT, RARE_DISC } from '../src/ui/birthDiscText.constants'
import type { CardLines } from '../src/ui/describeKind'
import type { PlanetCardLines } from '../src/ui/describePlanet'

const SEED = 1
const SUN = 12
const DWARF = 0.05 * SUN
const NOW = 5000

interface Row {
  id: number
  kind: number
  x?: number
  y?: number
  mass?: number
  age?: number
  flags?: number
  sysId?: number
  bornAt?: number
  rogueIdx?: number
  /* The stage of the pair it is, if it is one. */
  pair?: number
  mask?: number
  cut?: number
  forming?: number
}

function viewOf(rows: readonly Row[]): BodyView {
  const col = (of: (row: Row) => number): Float64Array => Float64Array.from(rows, of)
  return {
    count: rows.length,
    x: col((r) => r.x ?? 0),
    y: col((r) => r.y ?? 0),
    id: col((r) => r.id),
    kind: col((r) => r.kind),
    mass: col((r) => r.mass ?? SUN),
    age: col((r) => r.age ?? 1e6),
    life: col(() => 1e6),
    radius: col(() => 1),
    flags: col((r) => r.flags ?? 0),
    sysId: col((r) => r.sysId ?? -1),
    sysBornAt: col((r) => r.bornAt ?? -1),
    rogueIdx: col((r) => r.rogueIdx ?? 255),
    sysMask: col((r) => r.mask ?? 0),
    sysCut: col((r) => r.cut ?? 0),
    sysForming: col((r) => r.forming ?? 0),
    pairStage: col((r) => r.pair ?? 0),
    pairMassA: col((r) => (r.pair === undefined ? 0 : (r.mass ?? SUN) * 0.6)),
    pairMassB: col((r) => (r.pair === undefined ? 0 : (r.mass ?? SUN) * 0.4)),
    pairSep: col(() => 4),
  } as unknown as BodyView
}

function systemWith(fits: (system: SystemSpec, giant: PlanetSpec, id: number) => boolean): { id: number; system: SystemSpec; giant: PlanetSpec } {
  for (let id = 1; id < 6000; id++) {
    const system = systemOfStar(SEED, id)
    const giant = system.planets.find((planet) => planet.wide !== true && bornWithDisc(planet) && fits(system, planet, id))
    if (giant !== undefined) {
      return { id, system, giant }
    }
  }
  throw new Error('no such system')
}

/* A frame in which the giant is `part` of its disc's life old. */
function young({ id, giant }: { id: number; giant: PlanetSpec }, part: number, more: Partial<Row> = {}): BodyView {
  return viewOf([{ id, kind: Kind.Star, sysId: id, bornAt: NOW - part * discLastsS(discReachAU(giant, SUN)) - formsAt(SEED, id, giant), ...more }])
}

const moony = systemWith((_, giant) => giant.moons.length >= 2)

beforeEach(() => {
  fillDiscs(viewOf([]), NOW, SEED)
  fillLoneDiscs(viewOf([]), NOW, SEED)
})

describe('the disc a giant is born with', () => {
  test('every gas giant has one from its birth, no other world does, and it is gone at its age', () => {
    const { giant } = systemWith((_, planet) => 2 * discReachAU(planet, SUN) < 2.4)
    expect(discPart(giant, SUN, 0)).toBe(0)
    expect(discPart(giant, SUN, DISC_LASTS_S / 2)).toBe(0.5)
    expect(discPart(giant, SUN, DISC_LASTS_S)).toBeNull()
    expect(discPart(giant, SUN, -1)).toBeNull()
    expect(discPart({ ...giant, composition: 'iceGiant' }, SUN, 1)).toBeNull()
    expect(discPart({ ...giant, composition: 'rocky' }, SUN, 1)).toBeNull()
  })

  test('a wide one lasts longer, smoothly by its width and never less by it', () => {
    for (const wide of [0.1, 1, 2.4]) {
      expect(discLastsS(wide / 2)).toBe(120)
    }
    for (const wide of [5, 8, 40]) {
      expect(discLastsS(wide / 2)).toBe(DISC_LASTS_WIDE_S)
    }
    expect(DISC_LASTS_WIDE_S).toBe(360)
    expect(discLastsS(3.7 / 2)).toBeCloseTo(240, 6)
    let before = 120
    for (let wide = 2.3; wide < 5.2; wide += 0.01) {
      const lasts = discLastsS(wide / 2)
      expect(lasts).toBeGreaterThanOrEqual(before)
      expect(lasts - before).toBeLessThan(2)
      before = lasts
    }
  })

  test('the map, the star it goes round and the lone one all stretch its ages by its width', () => {
    const far = systemWith((_, planet) => 2 * discReachAU(planet, SUN) > 0.5)
    const great = { ...far.giant, x: (far.giant.x * 6) / (2 * discReachAU(far.giant, SUN)) }
    expect(discPart(great, SUN, 180)).toBeCloseTo(0.5, 6)
    expect(discPart(great, SUN, 359)).toBeLessThan(1)
    expect(discPart(great, SUN, 361)).toBeNull()
    /* A lighter star holds less, so the same giant's disc is wider round it and lasts longer. */
    const light = 0.004
    expect(2 * discReachAU(far.giant, light)).toBeGreaterThan(5)
    const born = NOW - 180 - formsAt(SEED, far.id, far.giant)
    fillDiscs(viewOf([{ id: far.id, kind: Kind.Star, sysId: far.id, bornAt: born, mass: light }]), NOW, SEED)
    expect(discOf(far.giant)?.part).toBeCloseTo(0.5, 6)
    fillDiscs(viewOf([{ id: far.id, kind: Kind.Star, sysId: far.id, bornAt: born }]), NOW, SEED)
    expect(discStands(discOf(far.giant))).toBe(false)
  })

  test('one that never formed, still forms or was lost wears none, nor one a pair cannot keep', () => {
    const bit = 1 << moony.giant.index
    fillDiscs(young(moony, 0.5), NOW, SEED)
    expect(listedGiantDisc(moony.giant)).toBe('plain')
    for (const gone of [{ forming: bit << NEVER_SHIFT }, { forming: bit }, { mask: bit }, { cut: moony.giant.x * 1.01 }]) {
      fillDiscs(young(moony, 0.5, gone), NOW, SEED)
      expect(discOf(moony.giant)).toBeNull()
      expect(listedGiantDisc(moony.giant)).toBeNull()
    }
    fillDiscs(young(moony, 0.5, { cut: moony.giant.x * 0.99, mask: ~bit & 0xff }), NOW, SEED)
    expect(discOf(moony.giant)).not.toBeNull()
    const seen = { kept: 0, lost: 0 }
    for (let id = 1; id < 400; id++) {
      for (const giant of systemOfStar(SEED, id).planets.filter(bornWithDisc)) {
        const view = young({ id, giant }, 0.1, { pair: 1 })
        const kept = pairKeepsPlanet(pairAt(SEED, view, 0, id)!, giant)
        fillDiscs(view, NOW, SEED)
        expect(discOf(giant) !== null).toBe(kept)
        seen[kept ? 'kept' : 'lost']++
      }
    }
    expect(seen.kept).toBeGreaterThan(5)
    expect(seen.lost).toBeGreaterThan(5)
  })

  test('it goes through four ages in order', () => {
    expect([0, 0.1, 0.3, 0.7, 1].map(discAgeOf)).toEqual([0, 0, 1, 2, 3])
  })

  test('it reaches 0.3 to 0.4 of the Hill radius, whatever the giant', () => {
    let seen = 0
    for (let id = 1; id < 400; id++) {
      for (const planet of systemOfStar(SEED, id).planets.filter(bornWithDisc)) {
        const share = discReachAU(planet, SUN) / hillRadiusAU(planet, SUN)
        expect(share).toBeGreaterThanOrEqual(DISC_HILL_SHARE[0] - 1e-9)
        expect(share).toBeLessThanOrEqual(DISC_HILL_SHARE[1] + 1e-9)
        seen++
      }
    }
    expect(seen).toBeGreaterThan(50)
  })

  test('Jupiter has a Hill radius of about a third of an AU, and a heavier star leaves a smaller one', () => {
    const jupiter = { composition: 'gasGiant', massEarth: 318, x: 5.2 / 2.7, e: 0 } as const
    expect(hillRadiusAU(jupiter, SUN)).toBeCloseTo(0.355, 1)
    expect(hillRadiusAU(jupiter, 8 * SUN)).toBeCloseTo(hillRadiusAU(jupiter, SUN) / 2, 6)
    expect(discSize(0.3).ratio).toBeGreaterThan(discSize(0.1).ratio)
  })

  test('on a long path it is held to the room it has where it comes nearest its star', () => {
    const round = { composition: 'gasGiant', massEarth: 318, x: 2, e: 0 } as const
    expect(hillRadiusAU({ ...round, e: 0.4 }, SUN)).toBeCloseTo(hillRadiusAU(round, SUN) * 0.6, 9)
  })

  test('it thins out and ends in the ring that stays, with no step', () => {
    let last = stageOf(0)
    expect(last).toMatchObject({ gaps: 0, density: 1, ring: 0 })
    for (let part = 0.005; part <= 1.0001; part += 0.005) {
      const next = stageOf(part)
      expect(next.density).toBeLessThanOrEqual(last.density + 1e-9)
      expect(Math.abs(next.density - last.density)).toBeLessThan(0.05)
      expect(Math.abs(next.gaps - last.gaps)).toBeLessThan(0.1)
      last = next
    }
    expect(last.density).toBeCloseTo(0, 6)
    expect(last.ring).toBeCloseTo(1, 6)
  })
})

describe('the disc on the page', () => {
  test('stands from the giant forming until its life is over, and leaves nothing behind', () => {
    const { giant } = moony
    fillDiscs(young(moony, -0.01), NOW, SEED)
    expect(discStands(discOf(giant))).toBe(false)
    fillDiscs(young(moony, 0.5), NOW, SEED)
    expect(discOf(giant)?.part).toBeCloseTo(0.5, 6)
    expect(listedGiantDisc(giant)).toBe('plain')
    fillDiscs(young(moony, 0.95), NOW, SEED)
    expect(discStands(discOf(giant))).toBe(true)
    expect(listedGiantDisc(giant)).toBeNull()
    fillDiscs(young(moony, 1.01), NOW, SEED)
    expect(listedGiantDisc(giant)).toBeNull()
    fillDiscs(young(moony, MOONS_OPEN_UNTIL + 0.01), NOW, SEED)
    expect(discOf(giant)).toBeNull()
    expect(planeOf(giant.moons[0])).toBeUndefined()
  })

  test('is the same after a reload', () => {
    const look = (): string => {
      const place = discPlaceOf(moony.system, moony.giant, 120)
      return JSON.stringify({ shape: place?.shape, gaps: place?.gaps, stage: place?.disc.stage, planes: place?.disc.planes })
    }
    for (const part of [0.1, 0.3, 0.45]) {
      fillDiscs(young(moony, part), NOW, SEED)
      look()
    }
    const before = look()
    fillDiscs(viewOf([]), NOW, SEED)
    fillDiscs(young(moony, 0.45), NOW, SEED)
    expect(look()).toBe(before)
  })

  test('keeps to the room between the paths and off the star', () => {
    let drawn = 0
    for (let id = 1; id < 400; id++) {
      const system = systemOfStar(SEED, id)
      for (const giant of system.planets.filter(bornWithDisc)) {
        fillDiscs(young({ id, giant }, 0.3), NOW, SEED)
        const disc = discOf(giant)
        expect(disc).not.toBeNull()
        const own = drawnOrbitRadius(giant.x)
        expect(disc!.room).toBeLessThanOrEqual(own * DISC_ROOM + 1e-9)
        for (const other of system.planets) {
          if (other !== giant) {
            expect(disc!.room).toBeLessThan(Math.abs(drawnOrbitRadius(other.x) - own))
          }
        }
        const { shape } = discPlaceOf(system, giant, 400)!
        expect(shape.outer).toBeLessThanOrEqual(Math.max(disc!.ratio * shape.r, shape.inner + 1) + 1e-9)
        drawn++
      }
    }
    expect(drawn).toBeGreaterThan(50)
  })

  /* Every moon shown in the disc has a gap of its own there, and all the gaps leave half of it. */
  const allHaveGaps = (system: SystemSpec, giant: PlanetSpec, zoom: number): boolean => {
    const { gaps, disc, shape } = discPlaceOf(system, giant, zoom)!
    const paths = moonPathsPx(system, giant, zoom, [])
    return (
      gaps.reduce((sum, gap) => sum + gap.wide, 0) <= GAPS_MOST + 0.02 &&
      disc.planes.every((plane, k) => {
        const at = (paths[k] - shape.inner) / (shape.outer - shape.inner)
        return !plane.shown || at <= 0 || at >= 1 || gaps.some((gap) => gap.wide > 0 && Math.abs(gap.at - at) < gap.wide / 2 + 0.002)
      })
    )
  }

  test('no moon shows inside it without a gap of its own', () => {
    for (const part of [0, 0.05, 0.15, 0.3, 0.6, 0.9]) {
      for (const zoom of [60, 160, 400, 1600]) {
        fillDiscs(young(moony, part), NOW, SEED)
        expect(allHaveGaps(moony.system, moony.giant, zoom)).toBe(true)
        if (part < 0.1) {
          expect(discOf(moony.giant)!.planes.some((plane) => plane.shown)).toBe(false)
        }
      }
    }
  })

  test('a moon that has come out as the view comes closer never goes again', () => {
    let moons = 0
    let late = 0
    for (let id = 1; id < 400; id++) {
      const system = systemOfStar(SEED, id)
      for (const giant of system.planets.filter((planet) => bornWithDisc(planet) && planet.moons.length > 0)) {
        fillDiscs(young({ id, giant }, 0.35), NOW, SEED)
        let last = giant.moons.map(() => false)
        for (let zoom = 8; zoom < 16000; zoom *= 1.07) {
          expect(allHaveGaps(system, giant, zoom)).toBe(true)
          const now = discOf(giant)!.planes.map((plane) => plane.shown)
          expect({ id, zoom, gone: last.some((was, k) => was && !now[k]) }).toEqual({ id, zoom, gone: false })
          late += now.filter((shown, k) => shown && !last[k] && zoom > 8).length
          last = now
        }
        moons += giant.moons.length
      }
    }
    expect(moons).toBeGreaterThan(200)
    expect(late).toBeGreaterThan(20)
  })

  test('the moon the player has picked stands in a gap of its own at any age, and the others are left as they were', () => {
    for (const part of [0.02, 0.35, 0.8]) {
      for (const zoom of [120, 1600, 30000]) {
        fillDiscs(young(moony, part), NOW, SEED)
        const { gaps, disc } = discPlaceOf(moony.system, moony.giant, zoom)!
        const before = gaps.map((gap) => ({ ...gap }))
        const shown = disc.planes.map((plane) => plane.shown)
        for (const moon of moony.giant.moons) {
          pickMoonPlane(moon)
          expect(allHaveGaps(moony.system, moony.giant, zoom) || gaps.length > before.length).toBe(true)
          expect(planeOf(moon)?.shown).toBe(true)
          expect(gaps.slice(0, before.length)).toEqual(before)
          const paths = moonPathsPx(moony.system, moony.giant, zoom, [])
          const { shape } = discPlaceOf(moony.system, moony.giant, zoom)!
          const at = (paths[moony.giant.moons.indexOf(moon)] - shape.inner) / (shape.outer - shape.inner)
          expect(at <= 0 || at >= 1 || gaps.some((gap) => gap.wide > 0.02 && Math.abs(gap.at - at) < 0.002)).toBe(true)
        }
        pickMoonPlane(null)
        discPlaceOf(moony.system, moony.giant, zoom)
        expect(disc.planes.map((plane) => plane.shown)).toEqual(shown)
        expect(gaps).toEqual(before)
      }
    }
  })

  test('asking how far it reaches at another zoom leaves the moons as they are drawn', () => {
    const { system, giant } = moony
    expect(discRatioAt(system, giant, 400)).toBe(0)
    fillDiscs(young(moony, 0.35), NOW, SEED)
    discPlaceOf(system, giant, 14)
    const drawn = JSON.stringify(discOf(giant)!.planes)
    const ratio = discRatioAt(system, giant, 400)
    expect(JSON.stringify(discOf(giant)!.planes)).toBe(drawn)
    expect(ratio * drawnPlanetPx(system, giant, 400)).toBeCloseTo(discPlaceOf(system, giant, 400)!.shape.outer, 6)
    expect(JSON.stringify(discOf(giant)!.planes)).not.toBe(drawn)
  })

  test('two giants side by side share the room between them, and one alone has more of it', () => {
    const shares = { giant: [] as number[], other: [] as number[] }
    for (let id = 1; id < 1500; id++) {
      const { planets } = systemOfStar(SEED, id)
      for (const giant of planets.filter(bornWithDisc)) {
        fillDiscs(young({ id, giant }, 0.3), NOW, SEED)
        const { room } = discOf(giant)!
        for (const p of planets.filter((other) => other !== giant)) {
          shares[bornWithDisc(p) ? 'giant' : 'other'].push(room / Math.abs(drawnOrbitRadius(p.x) - drawnOrbitRadius(giant.x)))
        }
      }
    }
    expect(Math.max(...shares.giant)).toBeCloseTo(DISC_ROOM_SHARED, 6)
    expect(Math.max(...shares.other)).toBeCloseTo(DISC_ROOM, 6)
  })

  test('its moons go round in its plane, near side up, and come back to the circles of the map after it', () => {
    const [moon] = moony.giant.moons
    expect(moonInFront(moon, 1)).toBe(true)
    fillDiscs(young(moony, 0.3), NOW, SEED)
    discPlaceOf(moony.system, moony.giant, 120)
    expect(moonInFront(moon, 1)).toBe(false)
    expect(planeOf(moon)!.flat).toBeLessThan(0.6)
    fillDiscs(young(moony, MOONS_OPEN_UNTIL), NOW, SEED)
    expect(planeOf(moon)?.flat ?? 1).toBeCloseTo(1, 1)
  })

  test('hides the lasting ring until the dust has gone', () => {
    fillDiscs(young(moony, 0.3), NOW, SEED)
    const place = discPlaceOf(moony.system, moony.giant, 120)
    expect(ringShareOf(place)).toBe(0)
    expect(discReachPx(place)).toBeGreaterThan(place!.shape.r)
    expect(ringShareOf(null)).toBe(1)
    expect(discReachPx(null)).toBe(0)
    expect(ringOut(moony.giant)).toBe(0)
    fillDiscs(young(moony, 0.99), NOW, SEED)
    expect(ringShareOf(discPlaceOf(moony.system, moony.giant, 120))).toBeGreaterThan(0.9)
    expect(ringOut(moony.giant)).toBeGreaterThan(0.9)
    fillDiscs(viewOf([]), NOW, SEED)
    expect(ringOut(moony.giant)).toBe(1)
  })
})

describe('a great disc', () => {
  /* The giant put far out and made heavy, with the room it would have there. */
  const wide = (part: number): NonNullable<ReturnType<typeof discOf>> => {
    fillDiscs(young(moony, part), NOW, SEED)
    const disc = discOf(moony.giant)!
    disc.reach = 2.5
    disc.room = 3
    return Object.assign(disc, discSize(disc.reach))
  }

  test('an ordinary one is as it was, and the size goes on from there with no step', () => {
    expect(discSize(0.11)).toEqual({ ratio: 5 + 2.2 * Math.log10(0.11 / 0.15), great: 0 })
    expect(discSize(1.2).great).toBe(0)
    expect(finenessOf(0)).toBe(1)
    let last = discSize(0.05)
    for (let reach = 0.05; reach < 20; reach *= 1.01) {
      const next = discSize(reach)
      expect(next.ratio).toBeGreaterThanOrEqual(last.ratio)
      expect(next.ratio - last.ratio).toBeLessThan(0.15)
      expect(next.ratio).toBeLessThanOrEqual(12)
      last = next
    }
    expect(discSize(1.6).ratio).toBeGreaterThan(8)
    expect(discSize(3.7).ratio).toBeGreaterThan(11)
  })

  test('has more and finer gaps, not the same picture larger', () => {
    const gapsIn = (great: number, part: number): number => {
      const { dust } = tableInto(newTable(), { seed: 7, great }, stageOf(part), [])
      const steps = Array.from(dust.subarray(1), (sum, q) => sum - dust[q])
      return steps.filter((left, q) => left === 0 && q > 0 && steps[q - 1] > 0).length
    }
    const { great } = discSize(2.5)
    expect(finenessOf(great)).toBeGreaterThan(1.5)
    expect(gapsIn(great, 0)).toBeLessThanOrEqual(1)
    expect(gapsIn(great, 0.3)).toBeGreaterThan(gapsIn(0, 0.3) + 6)
  })

  test('never shrinks while the view comes closer, and every moon in it has its gap', () => {
    for (const part of [0.3, 0.7]) {
      wide(part)
      let last = 0
      for (let zoom = 20; zoom < 14000; zoom *= 1.05) {
        const { gaps, disc, shape } = discPlaceOf(moony.system, moony.giant, zoom)!
        expect(shape.outer).toBeGreaterThanOrEqual(last - 1e-9)
        last = shape.outer
        const paths = moonPathsPx(moony.system, moony.giant, zoom, [])
        disc.planes.forEach((plane, k) => {
          const at = (paths[k] - shape.inner) / (shape.outer - shape.inner)
          if (plane.shown && at > 0 && at < 1) {
            expect(gaps.some((gap) => gap.wide > 0 && Math.abs(gap.at - at) < gap.wide / 2)).toBe(true)
          }
        })
      }
    }
  })

  test('a name stands beside all of it, not on it', () => {
    wide(0.3)
    const place = discPlaceOf(moony.system, moony.giant, 1600)!
    const room = discRoom(place, place.shape.r)
    expect(room.side).toBeGreaterThan(place.shape.r * 8)
    expect(room.side).toBeLessThanOrEqual(Math.ceil(place.shape.outer) + 2)
    expect(discRoom(null, 9)).toEqual({ r: 9 })
  })
})

describe('a disc with no star', () => {
  const lost = (id = 77): Row => ({ id, kind: Kind.Planet, mass: 0.01, flags: Flag.Rogue | Flag.Giant, age: 10, sysId: moony.id, rogueIdx: moony.giant.index })
  const host = (bornAt: number): Row => ({ id: moony.id, kind: Kind.Star, sysId: moony.id, bornAt })
  /* Stars with ids beside the host's that were born whenever: ids are not in the order of birth. */
  const others = [-2, -1, 1, 2, 3].map((k): Row => ({ id: moony.id + k, kind: Kind.Star, sysId: moony.id + k, bornAt: 700 * (k + 3) }))
  const bornFor = (part: number): number => NOW - part * discLastsS(discReachAU(moony.giant, SUN)) - formsAt(SEED, moony.id, moony.giant)

  test('a giant thrown out young keeps it, one as old as old stars has none', () => {
    fillLoneDiscs(viewOf([host(bornFor(0.25)), lost()]), NOW, SEED)
    expect(loneDiscOf(77)?.part).toBeCloseTo(0.25, 6)
    expect(discLoneName(77, true)).toBe(RARE_DISC.lost)
    expect(listedLoneDisc(77)).toBe(true)
    expect(loneSeenPx(77, 10, 1)).toBeGreaterThan(10)
    expect(loneRingShare(77)).toBe(0)
    expect(framedWithDisc({ ringOuter: 0 } as never, 77).ringOuter).toBeGreaterThan(1)
    fillLoneDiscs(viewOf([]), NOW, SEED)
    expect(loneDiscOf(77)).toBeNull()
    fillLoneDiscs(viewOf([host(NOW - 3000), lost()]), NOW, SEED)
    expect(loneDiscOf(77)).toBeNull()
    expect(discLoneName(77, true)).toBeNull()
    expect(loneRingShare(77)).toBe(1)
  })

  test('its age is that of the star it came from, whatever the stars with ids beside it are', () => {
    for (const part of [0.1, 0.6, 0.95]) {
      fillLoneDiscs(viewOf([]), NOW, SEED)
      fillLoneDiscs(viewOf([...others, host(bornFor(part)), lost()]), NOW, SEED)
      expect(loneDiscOf(77)?.part).toBeCloseTo(part, 6)
    }
    fillLoneDiscs(viewOf([]), NOW, SEED)
    fillLoneDiscs(viewOf([...others, host(bornFor(1.2)), lost()]), NOW, SEED)
    expect(loneDiscOf(77)).toBeNull()
  })

  test('its own row says when its system was born, whatever its old star says or where it is', () => {
    const own = { ...lost(), bornAt: bornFor(0.3) }
    for (const rows of [[own], [host(bornFor(0.8)), own], [host(NOW - 3000), own]]) {
      fillLoneDiscs(viewOf([]), NOW, SEED)
      fillLoneDiscs(viewOf(rows), NOW, SEED)
      expect(loneDiscOf(77)?.part).toBeCloseTo(0.3, 6)
    }
    fillLoneDiscs(viewOf([]), NOW, SEED)
    fillLoneDiscs(viewOf([host(bornFor(0.3)), { ...lost(), bornAt: NOW - 3000 }]), NOW, SEED)
    expect(loneDiscOf(77)).toBeNull()
    const early = formsAt(SEED, moony.id, moony.giant) + 5
    fillLoneDiscs(viewOf([]), early, SEED)
    fillLoneDiscs(viewOf([{ ...lost(), bornAt: 0 }]), early, SEED)
    expect(loneDiscOf(77)).not.toBeNull()
  })

  test('with its star gone before the page ever saw it none is made up, and one that is seen is kept', () => {
    fillLoneDiscs(viewOf([...others, lost()]), NOW, SEED)
    expect(loneDiscOf(77)).toBeNull()
    fillLoneDiscs(viewOf([host(bornFor(0.4)), lost(78)]), NOW, SEED)
    fillLoneDiscs(viewOf([lost(78)]), NOW + 12, SEED)
    expect(loneDiscOf(78)?.part).toBeCloseTo(0.5, 6)
  })

  test('a lost giant glows by its birth and cools with its disc', () => {
    expect(warmthAt(0)).toBe(1)
    expect(warmthAt(0.8)).toBeLessThan(1)
    expect(warmthAt(1)).toBe(0)
  })

  test('a young brown dwarf has one alone, never a star, an old dwarf or one of a pair', () => {
    expect(dwarfDiscPart(DWARF, 60, true)).toBe(0.5)
    expect(dwarfDiscPart(DWARF, 60, false)).toBeNull()
    expect(dwarfDiscPart(DWARF, DISC_LASTS_S, true)).toBeNull()
    expect(dwarfDiscPart(SUN, 60, true)).toBeNull()
    for (const pair of [undefined, 1]) {
      const view = viewOf([{ id: 5, kind: Kind.Star, mass: DWARF, age: 60, ...(pair === undefined ? {} : { pair }) }])
      expect(pairAt(SEED, view, 0, 5) === null).toBe(pair === undefined)
      fillLoneDiscs(view, NOW, SEED)
      expect(loneDiscOf(5) === null).toBe(pair !== undefined)
    }
  })

  test('the card says it in its own words, and stays as it was without one', () => {
    const lines = { name: 'A', kind: 'Lost gas giant', remnant: undefined } as unknown as CardLines
    expect(loneDiscLines(lines, null, true)).toBe(lines)
    expect(loneDiscLines(lines, RARE_DISC.lost, true)).toMatchObject({ kind: 'Lost gas giant', remnant: DISC_TEXT.lost })
    expect(loneDiscLines(lines, RARE_DISC.dwarf, false)).toMatchObject({ kind: RARE_DISC.dwarf, remnant: DISC_TEXT.dwarf })
  })
})

describe('a birth disc under the pointer', () => {
  const ZOOM = 400
  const camera = new Camera()
  camera.setView(2000, 2000)
  camera.zoom = ZOOM
  const pickView = (id: number, kind: number): PickView => ({ count: 1, id: [id], kind: [kind], x: [0], y: [0], radius: [0.001], sysId: [id], sysMask: [0], sysCut: [0], flags: [0] })
  const at = planetAnchorInto({ x: 0, y: 0 }, 1000, 1000, ZOOM, moony.giant, 0)
  const map = pickView(moony.id, Kind.Star)
  const hitAt = (dx: number, dy: number): unknown => pickTarget(map, camera, at.x + dx, at.y + dy, 0, SEED)
  const giantHit = { kind: 'planet', starIndex: 0, starId: moony.id, planetIndex: moony.giant.index }
  /* Points all over the disc's own plane at a share of the way from its inner to its outer edge. */
  const round = (share: number): { dx: number; dy: number }[] => {
    const { shape } = discPlaceOf(moony.system, moony.giant, ZOOM)!
    const far = shape.inner + (shape.outer - shape.inner) * share
    return Array.from({ length: 60 }, (_, k) => {
      const [a, b] = [far * Math.cos(k / 9.55), far * Math.sin(k / 9.55) * shape.flat]
      return { dx: a * Math.cos(shape.lean) - b * Math.sin(shape.lean), dy: a * Math.sin(shape.lean) + b * Math.cos(shape.lean) }
    })
  }

  test('is its giant on the map; past it, and once it has gone, is nothing', () => {
    fillDiscs(young(moony, 0.05), NOW, SEED)
    const rim = round(0.95)
    const hits = rim.map(({ dx, dy }) => hitAt(dx, dy))
    expect(hits.filter((hit) => (hit as { disc?: true } | null)?.disc === true).length).toBeGreaterThan(30)
    for (const hit of hits) {
      expect(hit).toMatchObject(giantHit)
    }
    expect(round(1.04).filter(({ dx, dy }) => hitAt(dx, dy) !== null)).toEqual([])
    fillDiscs(viewOf([]), NOW, SEED)
    expect(rim.every(({ dx, dy }) => (hitAt(dx, dy) as { disc?: true } | null)?.disc === undefined)).toBe(true)
  })

  test('a gap that a moon cleared is empty', () => {
    fillDiscs(young(moony, 0.5), NOW, SEED)
    const place = discPlaceOf(moony.system, moony.giant, ZOOM)!
    const gap = place.gaps.find(({ at: share, wide }) => share > 0.1 && share < 0.9 && wide > 0)!
    expect(round(gap.at).some(({ dx, dy }) => onPlace(place, dx, dy))).toBe(false)
    const beside = Array.from({ length: 40 }, (_, k) => k / 40).find((share) => share > gap.at && place.gaps.every((g) => Math.abs(g.at - share) > g.wide / 2 + 0.01))!
    expect(round(beside).every(({ dx, dy }) => onPlace(place, dx, dy))).toBe(true)
  })

  test('up close it is the giant drawn there, after a moon before it', () => {
    fillDiscs(young(moony, 0.05), NOW, SEED)
    const place = discPlaceOf(moony.system, moony.giant, ZOOM)!
    const [{ dx, dy }] = round(0.95)
    const actor = { layer: 1, sx: 300, sy: 300, r: place.shape.r, planetIndex: moony.giant.index, moonIndex: null, alpha: 1, disc: place }
    const moon = { ...actor, layer: 2, sx: 300 + dx, sy: 300 + dy, r: 2, moonIndex: 0, disc: null }
    const pick = (actors: (typeof actor | typeof moon)[]): unknown => pickWithClose(map, camera, 300 + dx, 300 + dy, 0, SEED, false, { starId: moony.id, planetIndex: moony.giant.index, actors })
    expect(pick([actor])).toMatchObject({ ...giantHit, disc: true })
    expect(pick([actor, moon])).toMatchObject({ kind: 'moon', moonIndex: 0 })
    expect(pick([{ ...actor, disc: null } as never])).toBeNull()
  })

  test('is its body where there is no star', () => {
    fillLoneDiscs(viewOf([{ id: 5, kind: Kind.Star, mass: DWARF, age: 20 }, { id: 6, kind: Kind.Star, mass: DWARF, age: 20 }, { id: 7, kind: Kind.Star, mass: DWARF, age: 20 }]), NOW, SEED)
    const id = [5, 6, 7].find((k) => loneDiscOf(k) !== null)!
    const { flat, lean } = loneDiscOf(id)!.way
    expect(flat).toBeLessThan(1)
    const reach = loneSeenPx(id, 20, 1) * 0.9
    const pick = (far: number): unknown => pickWithClose(pickView(id, Kind.Star), camera, 300 + far * Math.cos(lean), 300 + far * Math.sin(lean), 0, SEED, false, { starId: id, planetIndex: null, actors: [], self: { cx: 300, cy: 300, r: 20 } })
    expect(pick(reach)).toEqual({ kind: 'body', index: 0, disc: true })
    expect(pick(reach * 1.3)).toBeNull()
  })
})

describe('a disc in a picture of its own', () => {
  test('all of it fits, the greatest too', () => {
    for (const great of [0, 0.5, 1]) {
      for (const side of [22, 64, 96]) {
        fillDiscs(young(moony, 0.05), NOW, SEED)
        const disc = discOf(moony.giant)!
        disc.great = great
        disc.ratio = 7 + 5 * great
        const fb = new Framebuffer(side, side)
        fb.clear(C.void)
        const still = new DiscStill()
        still.ofGiant(disc, moony.giant, side, side * 0.4)
        still.lay(fb, side / 2, side / 2, disc, disc.stage, { x: -1, y: 0 }, 'far')
        still.lay(fb, side / 2, side / 2, disc, disc.stage, { x: -1, y: 0 }, 'near')
        const inked = (x: number): boolean => Array.from({ length: side }, (_, y) => fb.pixels[y * side + x]).some((ink) => ink !== C.void)
        expect(inked(0) || inked(side - 1)).toBe(false)
        const wide = Array.from({ length: side }, (_, x) => x).filter(inked)
        expect(wide.length).toBeGreaterThan(side * 0.75)
      }
    }
  })
})

describe('a disc before its star', () => {
  /* The inks that change on a star of radius `r` when the disc goes before it. */
  const onStar = (r: number, away: number): number[] => {
    fillDiscs(young(moony, 0.35), NOW, SEED)
    const place = discPlaceOf(moony.system, moony.giant, 1600)!
    const fb = new Framebuffer(400, 400)
    fb.clear(C.starYellow)
    const star = { x: 200 + place.shape.outer * away * Math.cos(place.shape.lean), y: 200 + place.shape.outer * away * Math.sin(place.shape.lean) - 6, r }
    drawBirthDisc(fb, place, 200, 200, { x: 1, y: 0 }, 1, 'far', star)
    drawBirthDisc(fb, place, 200, 200, { x: 1, y: 0 }, 1, 'near', star)
    const inks: number[] = []
    for (let y = 0; y < 400; y++) {
      for (let x = 0; x < 400; x++) {
        if (Math.hypot(x + 0.5 - star.x, y + 0.5 - star.y) < r && fb.pixels[y * 400 + x] !== C.starYellow) {
          inks.push(fb.pixels[y * 400 + x])
        }
      }
    }
    return inks
  }

  test('lays one plain dark band over a small one, and shows its plates on a large one', () => {
    for (const away of [-0.7, 0.5, 0.75]) {
      const band = onStar(4.5, away)
      expect(band.length).toBeGreaterThan(6)
      expect(band.length).toBeLessThan(40)
      expect(new Set(band)).toEqual(new Set([BAND_INK]))
      expect(new Set(onStar(16, away)).size).toBeGreaterThan(1)
    }
  })
})

describe('discs that wait to be painted anew', () => {
  test('take turns: none of three is left out while all of them age every frame', () => {
    const shape = { r: 4, inner: 6, outer: 24, flat: 0.4, lean: 0.2 }
    const discs = [new KeptDisc(), new KeptDisc(), new KeptDisc(), new KeptDisc(), new KeptDisc()]
    const frame = (part: number): string[] => {
      beginDiscs()
      return discs.map((disc, k) => {
        disc.paint({ seed: k + 1, great: 0 }, stageOf(part), shape, [], false, 100, 100, 200, 200)
        return JSON.stringify([...disc.picture.ink])
      })
    }
    let last = frame(0.4)
    const renewed = discs.map(() => 0)
    for (let k = 1; k <= 30; k++) {
      const now = frame(0.4 + k * 0.015)
      now.forEach((ink, d) => (renewed[d] += ink === last[d] ? 0 : 1))
      last = now
    }
    expect(Math.min(...renewed)).toBeGreaterThanOrEqual(10)
    expect(renewed.reduce((sum, n) => sum + n, 0)).toBeLessThanOrEqual(60)
  })
})

describe('the whole scene', () => {
  const [W, H] = [220, 160]
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = 420
  const giantAt = planetAnchorInto({ x: 0, y: 0 }, 0, 0, 1, moony.giant, 0)
  camera.x = giantAt.x
  camera.y = giantAt.y
  /* The star stands at the middle of the world; nothing but the giant's age differs from draw to draw. */
  const drawnAt = (scene: SceneRenderer, part: number): Uint8Array => {
    const view = { ...young(moony, part), x: [0], y: [0], vx: [0], vy: [0], radius: [0.001] } as unknown as BodyView
    scene.draw(view, camera, { epoch: 'cosmos', time: 0, realTime: 1, simTime: NOW, systemTime: 0, showDarkMatter: false })
    return scene.fb.pixels.slice()
  }
  const between = (a: Uint8Array, b: Uint8Array): { above: number; below: number } => {
    const count = { above: 0, below: 0 }
    a.forEach((ink, at) => {
      if (ink !== b[at]) {
        count[Math.floor(at / W) < H / 2 ? 'above' : 'below']++
      }
    })
    return count
  }

  test('draws a young giant in its disc, the half behind it and the half before it, and not an old one', () => {
    const scene = new SceneRenderer(W, H, SEED)
    const bare = drawnAt(scene, 1.5)
    const ringed = between(drawnAt(scene, 0.05), bare)
    expect(ringed.above).toBeGreaterThan(300)
    expect(ringed.below).toBeGreaterThan(300)
    expect(between(drawnAt(scene, 1.5), bare)).toEqual({ above: 0, below: 0 })
  })

  test('and paints it anew as it ages', () => {
    const scene = new SceneRenderer(W, H, SEED)
    for (const part of [0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6]) {
      drawnAt(scene, part)
    }
    const aged = drawnAt(scene, 0.6)
    drawnAt(scene, 1.5)
    expect(between(aged, drawnAt(scene, 0.6))).toEqual({ above: 0, below: 0 })
  })
})

describe('beside a young giant', () => {
  test('the scene reads who alone wears a disc from the frame it draws', () => {
    const camera = new Camera()
    camera.setView(200, 200)
    const scene = new SceneRenderer(200, 200, SEED)
    const drawn = (age: number): boolean => {
      const view = { ...viewOf([{ id: 5, kind: Kind.Star, mass: DWARF, age }]), x: [0], y: [0], radius: [0.001] } as unknown as BodyView
      scene.draw(view, camera, { epoch: 'cosmos', time: 0, realTime: 1, simTime: NOW, systemTime: 0, showDarkMatter: false })
      return loneDiscOf(5) !== null
    }
    expect([drawn(20), drawn(5000)]).toEqual([true, false])
  })

  test('its lasting ring hides craft only once it has come out of the dust', () => {
    const found = systemWith((_, giant) => (ringSpecFor(giant, 'gas-giant')?.outer ?? 0) > 1.6)
    const { id, system, giant } = found
    const state = { epoch: 'cosmos', time: 0, realTime: 0, showDarkMatter: false } as const
    const sys = { index: 0, id, sysId: id, wx: 0, wy: 0, sx: 500, sy: 500, dist: 0, radius: 0, base: 1, spec: system, full: system, light: starLight(SUN), mass: SUN, pair: null }
    /* The pixels over the giant, where the near half of its ring lies, that hide a craft. */
    const hides = (part: number): number => {
      fillDiscs(young(found, part), NOW, SEED)
      placeDiscs(state, sys, [], [{ ...giant, moons: [] }], 1600, 0)
      const at = planetAnchorInto({ x: 0, y: 0 }, 500, 500, 1600, giant, 0)
      const r = drawnPlanetPx(system, giant, 1600)
      let n = 0
      for (let y = Math.floor(at.y - 4 * r); y < at.y; y++) {
        for (let x = Math.floor(at.x - 4 * r); x < at.x + 4 * r; x++) {
          n += Math.hypot(x - at.x, y - at.y) > r + 2 && hidesCraft(x, y) ? 1 : 0
        }
      }
      return n
    }
    const old = hides(1.5)
    expect(old).toBeGreaterThan(20)
    expect(hides(0.3)).toBe(0)
    expect(hides(0.99)).toBe(old)
  })

  test('a brown dwarf in its own close-up is left out of the map, and its disc with it', () => {
    const camera = new Camera()
    camera.setView(200, 200)
    camera.zoom = 6000
    camera.x = 0
    camera.y = 0
    const view = { ...viewOf([{ id: 5, kind: Kind.Star, mass: DWARF, age: 20 }]), x: [0], y: [0], radius: [0.001] } as never
    fillLoneDiscs(view, NOW, SEED)
    const inked = (close: { starId: number } | undefined): number => {
      const fb = new Framebuffer(200, 200)
      const swarms = { of: () => 0, drew: () => false } as never
      drawBodies(fb, view, camera, { epoch: 'cosmos', time: 0, realTime: 0, close } as never, 1, 0, 1, SEED, () => 0, new MapHoles(), new MemberYield(), swarms, new Set())
      return fb.pixels.filter((ink) => ink !== fb.pixels[0]).length
    }
    expect(inked(undefined)).toBeGreaterThan(500)
    expect(inked({ starId: 6 })).toBe(inked(undefined))
    expect(inked({ starId: 5 })).toBe(0)
  })
})

describe('the card of a young giant', () => {
  const globals = globalThis as { document?: unknown }
  const real = globals.document
  beforeAll(() => {
    globals.document = { createElement: () => ({ style: { setProperty: () => undefined }, classList: { add: () => undefined }, dataset: {}, getContext: () => null }) }
  })
  afterAll(() => {
    globals.document = real
  })
  const cardOf = (found: { id: number; giant: PlanetSpec }, part: number): { lines: PlanetCardLines; tips: string[]; now: number } => {
    fillDiscs(young(found, part), NOW, SEED)
    const lines = { cls: 'Gas giant' } as PlanetCardLines
    const steps = birthDiscCard(lines, found.giant)
    return { lines, tips: steps.map(({ tip }) => tip ?? ''), now: steps.findIndex(({ state }) => state === 'now') }
  }

  test('says how wide the disc is from side to side', () => {
    const { lines } = cardOf(moony, 0.35)
    const said = Number.parseFloat(lines.mark!.chip!.text)
    expect(said / (2 * discReachAU(moony.giant, SUN))).toBeCloseTo(1, 1)
    expect(lines.cls).toBe('Young gas giant')
  })

  test('tells of moons and their gaps only where there are moons', () => {
    const bare = systemWith((_, giant) => giant.moons.length === 0)
    const withMoons = cardOf(moony, 0.35)
    expect(withMoons.now).toBe(1)
    expect(withMoons.lines.mark!.story).toBe(DISC_TEXT.story[1])
    expect(withMoons.tips[1]).toContain('moons')
    const without = cardOf(bare, 0.35)
    expect(without.lines.mark!.story).toBe(DISC_TEXT.noMoons)
    expect([without.lines.mark!.story, without.lines.mark!.chip?.tip, ...without.tips].join(' ')).not.toMatch(/moon|gap/i)
  })

  test('names the ring that is left only where one is', () => {
    const ringed = systemWith((_, giant) => ringSpecFor(giant, 'gas-giant') !== null)
    const none = systemWith((_, giant) => ringSpecFor(giant, 'gas-giant') === null)
    expect(cardOf(ringed, 0.9).tips[3]).toContain(DISC_TEXT.ringLeft)
    expect(cardOf(none, 0.9).tips[3]).toContain(DISC_TEXT.ages[3])
    expect(cardOf(none, 1.01).tips).toEqual([])
  })
})
