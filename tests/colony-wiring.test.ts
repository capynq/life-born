import { describe, expect, test } from 'bun:test'
import { CivLooks } from '../src/app/civLooks'
import type { CivBook, CivInfo, Epitaph } from '../src/app/civBook'
import { candidatesOf } from '../src/features/life/facts'
import { CloseBodyRig, type RigPrep } from '../src/render/closeBodyRig'
import { GROWN_STEPS, STEP_DRAWS } from '../src/render/colonies/colonies.constants'
import { colonyMark, type ColonyLook } from '../src/render/colonies/colonyRule'
import { sitesLaid, siteSlices } from '../src/render/colonies/colonySites'
import { ColonyView } from '../src/render/colonies/colonyView'
import { Framebuffer } from '../src/render/framebuffer'
import { drawGlobe, TAU } from '../src/render/globe'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { planetSeed, representativeTempK, samplePlanet } from '../src/surface'
import { CIV_MODE } from '../src/surface/civLook'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { whole } from '../src/surface/slices'
import { STAGE } from '../src/systems/civ/config'
import type { PlanetClass } from '../src/systems/types'

/* Colonies (LB-143) from the civ tables to the globes that show them. */

const SEED = 1
const YEAR = 1e10

interface Light { sys: number; civ: number; share: number; colony: number }

const person = (p: Partial<CivInfo>): CivInfo => ({ id: 1, stage: STAGE.starfaring, homeHost: 10, slot: 2, seatHost: 10, seatSlot: 2, homeSys: 10, parent: -1, pattern: 0, peak: 5, cover: 0.4, flags: 0, ring: 0, ...p }) as CivInfo
const epitaph = (p: Partial<Epitaph>): Epitaph => ({ id: 1, homeSys: 10, parent: -1, slot: 2, stars: true, peak: 9, ended: YEAR - 5e5, ...p }) as Epitaph

class Tables {
  rev = 0
  worldYear = YEAR
  civs = new Map<number, CivInfo>()
  epitaphs = new Map<number, Epitaph>()
  sys: number[] = []
  civ: number[] = []
  share: number[] = []
  colony: number[] = []
  count = 0

  set(civs: CivInfo[], lights: Light[], epitaphs: Epitaph[] = []): this {
    this.rev++
    this.civs = new Map(civs.map((c) => [c.id, c]))
    this.epitaphs = new Map(epitaphs.map((e) => [e.id, e]))
    this.count = lights.length
    this.sys = lights.map((l) => l.sys)
    this.civ = lights.map((l) => l.civ)
    this.share = lights.map((l) => l.share)
    this.colony = lights.map((l) => l.colony)
    return this
  }

  isMark(): boolean {
    return false
  }
}

const looksOf = (tables: Tables, phase = new Map<number, number>()): CivLooks => new CivLooks({ seed: SEED, book: tables as unknown as CivBook, hues: { hueOf: () => 5 }, phase })

/* The first system with that many worlds that could carry life. */
function systemWith(n: number): { sys: number; slots: number[] } {
  for (let sys = 1; ; sys++) {
    const mask = candidatesOf(SEED, sys)
    const slots = Array.from({ length: 8 }, (_, k) => k).filter((k) => ((mask >>> k) & 1) === 1)
    if (slots.length === n && mask < 256) {
      return { sys, slots }
    }
  }
}

describe('which world shows a colony', () => {
  test('the one the sim names on a settled light, as grown as the share, never the birth world', () => {
    const looks = looksOf(new Tables().set([person({})], [{ sys: 10, civ: 1, share: 0.5, colony: 1 }, { sys: 11, civ: 1, share: 1, colony: 4 }, { sys: 12, civ: 1, share: 1, colony: -1 }]))
    expect(looks.colonyAt(10, 10, 1)).toEqual({ grown: 0.5, lit: 1, hue: 5, ruined: false })
    expect(looks.colonyAt(11, 11, 4)?.grown).toBe(1)
    expect([looks.colonyAt(10, 10, 2), looks.colonyAt(11, 11, 3), looks.colonyAt(12, 12, 0)]).toEqual([null, null, null])
  })

  test('none before the leap; its lights out in a dark age', () => {
    const lights = [{ sys: 11, civ: 1, share: 1, colony: 4 }]
    expect(looksOf(new Tables().set([person({ stage: STAGE.spacefaring })], lights)).colonyAt(11, 11, 4)).toBeNull()
    const lit = Array.from({ length: 16 }, (_, pattern) => pattern).flatMap((pattern) => [0, 1, 2, 3].map((phase) => {
      const looks = looksOf(new Tables().set([person({ pattern })], lights), new Map([[1, phase]]))
      return [looks.colonyAt(11, 11, 4)!.lit, looks.markOf(10, 10, 2)!.mode === CIV_MODE.dark ? 0 : 1]
    }))
    expect(lit.every(([colony, home]) => colony === home)).toBe(true)
    expect(new Set(lit.map(([colony]) => colony)).size).toBe(2)
  })

  test('full on a world that became its people\'s own, by breaking away or by a moved capital', () => {
    const free = person({ id: 2, stage: STAGE.worldwide, homeHost: -1, slot: -1, seatHost: -1, seatSlot: -1, homeSys: 11, parent: 1 })
    expect(looksOf(new Tables().set([free], [{ sys: 11, civ: 2, share: 0.2, colony: 4 }])).colonyAt(11, 11, 4)?.grown).toBe(1)
    const moved = person({ seatHost: 11, seatSlot: 3 })
    const looks = looksOf(new Tables().set([moved], [{ sys: 11, civ: 1, share: 0.2, colony: 4 }]))
    expect([looks.colonyAt(11, 11, 3)?.grown, looks.colonyAt(11, 11, 4)?.grown]).toEqual([1, 0.2])
  })
})

describe('what an ended people leaves', () => {
  test('ruins where the page saw its colony, while ruins last, until somebody else settles there', () => {
    const tables = new Tables().set([person({})], [{ sys: 11, civ: 1, share: 1, colony: 4 }])
    const looks = looksOf(tables)
    looks.observe()
    tables.set([], [], [epitaph({})])
    expect(looks.colonyAt(11, 11, 4)).toMatchObject({ lit: 0, ruined: true })
    expect(looks.colonyAt(11, 11, 3)).toBeNull()
    tables.set([], [], [epitaph({ ended: 1e9 })])
    expect(looks.colonyAt(11, 11, 4)).toBeNull()
    tables.set([person({ id: 3 })], [{ sys: 11, civ: 3, share: 1, colony: 4 }], [epitaph({})])
    expect(looks.colonyAt(11, 11, 4)?.ruined).toBe(false)
  })

  test('no ruins where the light was lost while its people lived on, before a reload or after it', () => {
    const tables = new Tables().set([person({})], [{ sys: 11, civ: 1, share: 1, colony: 4 }])
    const looks = looksOf(tables)
    looks.observe()
    tables.set([person({})], [])
    expect(looks.colonyAt(11, 11, 4)).toBeNull()
    tables.set([], [], [epitaph({})])
    expect([looks, looksOf(tables)].map((l) => l.colonyAt(11, 11, 4))).toEqual([null, null])
  })

  test('none on a second world of its home system either, once the page has seen that light go', () => {
    const { sys, slots: [birth, other] } = systemWith(2)
    const alive = person({ homeHost: 99, homeSys: sys, slot: birth })
    const tables = new Tables().set([alive], [{ sys, civ: 1, share: 1, colony: other }])
    const looks = looksOf(tables)
    looks.observe()
    tables.set([alive], [])
    expect(looks.colonyAt(99, sys, other)).toBeNull()
    tables.set([], [], [epitaph({ homeSys: sys, slot: birth })])
    expect(looks.colonyAt(99, sys, other)).toBeNull()
  })

  test('a birth world of two peoples shows the ruins of the last to end', () => {
    const ends = [epitaph({ id: 1, ended: YEAR - 9e5 }), epitaph({ id: 2, ended: YEAR - 1e5 })]
    for (const order of [ends, [...ends].reverse()]) {
      const looks = new CivLooks({ seed: SEED, book: new Tables().set([], [], order) as unknown as CivBook, hues: { hueOf: (civ: number) => civ }, phase: new Map() })
      expect(looks.markOf(99, 10, 2)?.hue).toBe(2)
    }
  })

  test('the same ruins before and after a reload from a people that turned inward, and on every birth world', () => {
    const { sys, slots: [birth, other] } = systemWith(2)
    const inward = epitaph({ homeSys: sys, slot: birth, stars: false, peak: 1 })
    const tables = new Tables().set([person({ stage: STAGE.inward, homeHost: 99, homeSys: sys, slot: birth, peak: 1 })], [{ sys, civ: 1, share: 1, colony: other }])
    const looks = looksOf(tables)
    expect(looks.colonyAt(99, sys, other)?.ruined).toBe(false)
    tables.set([], [], [inward])
    const [before, after] = [looks, looksOf(tables)].map((l) => ({ colony: l.colonyAt(99, sys, other), home: l.markOf(99, sys, birth), none: l.markOf(99, sys, other) }))
    expect(before.colony?.ruined).toBe(true)
    expect(before.home?.stage).toBe(STAGE.ended)
    expect(before.none).toBeUndefined()
    expect(after).toEqual(before)
  })

  test('after a reload only in its home system, and only where one world alone can have been the colony', () => {
    const two = systemWith(2)
    const three = systemWith(3)
    const at = (sys: number, planet: number, e: Partial<Epitaph>): ColonyLook | null => looksOf(new Tables().set([], [], [epitaph({ homeSys: sys, ...e })])).colonyAt(99, sys, planet)
    expect(at(two.sys, two.slots[1], { slot: two.slots[0] })?.ruined).toBe(true)
    expect(at(two.sys, two.slots[0], { slot: two.slots[0] })).toBeNull()
    expect(at(two.sys, two.slots[1], { slot: two.slots[0], stars: false, peak: 0 })).toBeNull()
    expect(three.slots.map((planet) => at(three.sys, planet, { slot: three.slots[0] }))).toEqual([null, null, null])
    expect(two.slots.map((planet) => at(two.sys, planet, { slot: -1, parent: 1 }))).toEqual([null, null])
  })
})

const LOOK: ColonyLook = { grown: 0.5, lit: 1, hue: 3, ruined: false }
const LIGHT = { x: -0.7, y: -0.7 }

const prepOf = (cls: PlanetClass, sys: number, colony?: ColonyLook | null): RigPrep => ({ planet: samplePlanet(cls, planetSeed(sys, 3)), cls, starSeed: sys, seedIndex: 3, tempK: representativeTempK(cls), look: { ...NEUTRAL_LOOK }, colony })

const drawn = (globe: CloseBodyRig['globe'], rig: CloseBodyRig, viewLon = 0): Uint8Array => {
  const fb = new Framebuffer(120, 120)
  fb.clear(0)
  globe.draw(fb, 60, 60, 50, rig.slot, LIGHT, 0, { clouds: false, viewLon })
  return fb.pixels
}

/* Draws until the ground has no finer level left to bake: that work has a wall-clock budget, so no count of draws ends it. */
const groundDone = (rig: CloseBodyRig, viewLon = 0): Uint8Array => {
  const inner = rig.globe as unknown as { ground: { pending: boolean }; detail: { pending: boolean } | null }
  let last = drawn(rig.globe, rig, viewLon)
  for (let still = 0; still < 20; still = inner.ground.pending || inner.detail?.pending === true ? 0 : still + 1) {
    last = drawn(rig.globe, rig, viewLon)
  }
  return last.slice()
}

describe('the globe it stands on', () => {
  const facing = (rig: CloseBodyRig): number => sitesLaid(rig.slot.current!, rig.slot.climateMap ?? undefined)![0].place.lon * TAU - 1.5 * Math.PI

  test('a world first seen with one is laid out as it is made, whole or a slice at a time, and shows it at once', () => {
    for (const urgent of [true, false]) {
      const rig = new CloseBodyRig()
      const prep = prepOf('barren', urgent ? 41 : 42, LOOK)
      for (let k = 0; k < 500 && !rig.ready; k++) {
        rig.prepare(prep, LIGHT, 0, urgent)
      }
      const bare = new CloseBodyRig()
      bare.prepare({ ...prep, colony: null }, LIGHT, 0)
      const lon = facing(rig)
      expect(drawn(rig.globe, rig, lon)).not.toEqual(drawn(bare.globe, bare, lon))
      expect(drawn(rig.small, rig, lon)).not.toEqual(drawn(bare.small, bare, lon))
    }
  })

  test('one that comes later builds up, turns to ruins without a jump and leaves the bare world behind', () => {
    const rig = new CloseBodyRig()
    const show = (colony: ColonyLook | null, draws: number, lon: number): number[] => Array.from({ length: draws }, () => {
      rig.prepare(prepOf('barren', 43, colony), LIGHT, 0)
      return drawn(rig.globe, rig, lon).reduce((n, p, k) => n + (p === bare[k] ? 0 : 1), 0)
    })
    let bare: Uint8Array = new Uint8Array(0)
    rig.prepare(prepOf('barren', 43), LIGHT, 0)
    whole(siteSlices(rig.slot.current!, rig.slot.climateMap ?? undefined))
    const lon = facing(rig)
    bare = groundDone(rig, lon)
    const all = GROWN_STEPS * STEP_DRAWS + 4
    const rise = show({ ...LOOK, grown: 1 }, all, lon)
    expect(rise[0]).toBeLessThan(rise[all - 1] / 2)
    expect(Math.max(...rise.slice(1).map((n, k) => n - rise[k]))).toBeLessThan(rise[all - 1] / 4)
    expect(show({ ...LOOK, grown: 1, lit: 0, ruined: true }, all, lon)[all - 1]).toBeGreaterThan(0)
    expect(show(null, all, lon)[all - 1]).toBe(0)
  })

  test('a resting world draws nothing anew for a colony that does not change', () => {
    const rig = new CloseBodyRig()
    rig.prepare(prepOf('barren', 44, LOOK), LIGHT, 0)
    groundDone(rig)
    const { renders } = rig.globe.stats
    for (let k = 0; k < 50; k++) {
      rig.prepare(prepOf('barren', 44, { ...LOOK }), LIGHT, 0)
      drawn(rig.globe, rig)
    }
    expect(rig.globe.stats.renders).toBe(renders)
  })
})

describe('a small picture', () => {
  test('shows it, but not under a view that marks the towns itself', () => {
    const slot = new PortraitSurface()
    slot.select(samplePlanet('barren', planetSeed(11, 3)), 'barren', 11, 3, representativeTempK('barren'), 0.25, 0, { ...NEUTRAL_LOOK })
    const surface = slot.current!
    const climate = slot.climateMap ?? undefined
    const colony = new ColonyView()
    colony.settle(surface, climate, LOOK)
    const rotation = sitesLaid(surface, climate)![0].place.lon * TAU - 1.5 * Math.PI
    const draw = (more: object): Uint8Array => {
      const fb = new Framebuffer(48, 48)
      fb.clear(0)
      drawGlobe(fb, fb.emissive, 24, 24, 21, surface, { rotation, lightDir: LIGHT, clouds: false, ...more }, climate)
      return fb.pixels
    }
    expect(draw({ colony })).not.toEqual(draw({}))
    expect(draw({ colony, towns: false })).toEqual(draw({ towns: false }))
  })

  test('is drawn again when the colony grows, darkens, falls or changes hands', () => {
    const marks = [null, LOOK, { ...LOOK, grown: 1 }, { ...LOOK, lit: 0 }, { ...LOOK, lit: 0, ruined: true }, { ...LOOK, hue: 4 }].map(colonyMark)
    expect(new Set(marks).size).toBe(marks.length)
    expect(colonyMark({ ...LOOK, grown: 0.51 })).toBe(colonyMark(LOOK))
  })
})
