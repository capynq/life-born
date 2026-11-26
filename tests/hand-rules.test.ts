import { describe, expect, test } from 'bun:test'
import { HAND } from '../src/config'
import { Kind } from '../src/sim/bodies'
import {
  applyHit,
  buildRow,
  climateStep,
  effectivePlanet,
  effectiveSpec,
  fluxOfStep,
  foldBins,
  hazardRow,
  impactsInBin,
  inShieldWindow,
  scratchImpacts,
  withClimateStep,
  type BombardCursor,
  type HazardRow,
  type HitHandler,
  type ImpactTier,
  type ShieldRow,
} from '../src/systems/bombardment'
import { planetStateFor } from '../src/systems/classify'
import { AU_PER_X } from '../src/systems/constants'
import {
  cometDepth,
  cometOceansBit,
  cometOrganicsBit,
  forecastOf,
  HAND_REFUSAL,
  handOutcome,
  sameKey,
  scheduledHits,
  shieldLead,
  type CometEffect,
  type HandSchedule,
  type HandWorld,
  type ShieldEffect,
} from '../src/systems/hand'
import { habitabilityLight } from '../src/systems/habitability'
import { handReset, openLife, stalled, type LifeSlot } from '../src/systems/life'
import { systemOfStar } from '../src/systems/seed'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import type { Composition, PlanetSpec, SystemSpec } from '../src/systems/types'

const SEED = 41
const SYS = 9
const LIGHT = habitabilityLight(GAME_MASS_PER_SUN)
const ZONE_X = (LIGHT.hzInnerAU + LIGHT.hzOuterAU) / 2 / AU_PER_X
const FAR_X = 3

function planet(index: number, composition: Composition, x: number, massEarth: number, wet: boolean): PlanetSpec {
  return { name: `P${index}`, index, x, e: 0, omega: 0, m0: 0, period: 100, composition, massEarth, radiusEarth: 1, wet, moons: [] }
}

function system(planets: PlanetSpec[]): SystemSpec {
  return { designation: 'LB-HAND', planets, belts: [] }
}

function world(p: PlanetSpec, over: Partial<HandWorld> = {}): HandWorld {
  return { planet: p, moon: -1, rogue: false, traits: 0, climate: 0, comet: 0, view: { light: LIGHT, mask: 0, cut: 0, forming: 0, pair: null }, life: undefined, lifeKey: { seed: SEED, sysId: SYS }, ...over }
}

function living(slot: number, mode: 1 | 2, rung: number, tries = 0): LifeSlot {
  return { ...openLife(slot, mode, 0), rung, tries, banked: 12 }
}

/* A rung-1 surface entry whose pass to rung 2 failed (stalled) or held, found by its tries salt. */
function microbes(slot: number, wantStalled: boolean): LifeSlot {
  for (let tries = 0; tries < 2000; tries++) {
    const entry = living(slot, 1, 1, tries)
    if (stalled(entry, { seed: SEED, sysId: SYS }) === wantStalled) {
      return entry
    }
  }
  throw new Error('no entry found')
}

const comet = (w: HandWorld) => handOutcome(w, { power: 'comet' })
const cometEffect = (w: HandWorld): CometEffect => comet(w).effect as CometEffect
const climate = (w: HandWorld, dir: 1 | -1) => handOutcome(w, { power: 'climate', dir })

const earthDry = planet(2, 'rocky', ZONE_X, 1, false)
const earthWet = planet(2, 'rocky', ZONE_X, 1, true)

describe('the comet on a lifeless world', () => {
  test('a dry world of 0.2 Earth masses or more gets oceans, and organics when that makes it surface-habitable', () => {
    const out = comet(world(earthDry))
    const effect = out.effect as CometEffect
    expect(out.refusal).toBe(HAND_REFUSAL.none)
    expect(out.cost).toBe(HAND.cost.delivery)
    expect(out.before).toEqual({ cls: 'desert', mode: 0 })
    expect(out.after).toEqual({ cls: 'temperate', mode: 1 })
    expect(effect.kind).toBe('water')
    expect(effect.traits).toBe(1 << 2)
    expect(effect.credit).toBe(HAND.organics)
    expect(effect.comet).toBe(cometOceansBit(2) | cometOrganicsBit(2))
    expect(effect.fall).toBeNull()
  })

  test('water on a world that stays out of the zone brings no organics; a bare dry world gets its air back with the water', () => {
    const far = planet(1, 'rocky', FAR_X, 1, false)
    const effect = cometEffect(world(far))
    expect(effect.kind).toBe('water')
    expect(effect.credit).toBe(0)
    expect(effect.comet).toBe(cometOceansBit(1))
    const bare = cometEffect(world(earthDry, { traits: 1 << (8 + 2) }))
    expect(bare.kind).toBe('water')
    expect(bare.traits).toBe(1 << 2)
  })

  test('a wet world whose air was worn away gets it back, with no organics', () => {
    const out = comet(world(earthWet, { traits: 1 << (8 + 2) }))
    const effect = out.effect as CometEffect
    expect(out.before.cls).toBe('barren')
    expect(out.after).toEqual({ cls: 'temperate', mode: 1 })
    expect(effect.kind).toBe('air')
    expect(effect.traits).toBe(0)
    expect(effect.credit).toBe(0)
    expect(effect.comet).toBe(0)
  })

  test('a habitable world with no life yet gets organics once', () => {
    const fresh = world(earthWet, { life: living(2, 1, 0) })
    const effect = cometEffect(fresh)
    expect(effect.kind).toBe('organics')
    expect(effect.credit).toBe(HAND.organics)
    expect(effect.traits).toBe(0)
    expect(effect.comet).toBe(cometOrganicsBit(2))
    expect(comet({ ...fresh, comet: effect.comet }).refusal).toBe(HAND_REFUSAL.nothingToDeliver)
    expect(cometEffect(world(earthWet)).kind).toBe('organics')
  })

  test('nothing to deliver to a wet, aired world off the zone; too small below 0.2 Earth masses', () => {
    expect(comet(world(planet(1, 'rocky', FAR_X, 1, true))).refusal).toBe(HAND_REFUSAL.nothingToDeliver)
    expect(comet(world(planet(1, 'rocky', ZONE_X, 0.1, false))).refusal).toBe(HAND_REFUSAL.tooSmall)
    expect(comet(world(planet(1, 'rocky', FAR_X, 0.1, true))).refusal).toBe(HAND_REFUSAL.tooSmall)
    expect(comet(world(planet(1, 'icy', FAR_X, 1, true), { life: living(1, 2, 0) })).refusal).toBe(HAND_REFUSAL.nothingToDeliver)
  })

  test('a forming slot is refused, and a stripped, engulfed or never-formed one is gone', () => {
    const view = world(earthDry).view
    expect(comet(world(earthDry, { view: { ...view, forming: 1 << 2 } })).refusal).toBe(HAND_REFUSAL.forming)
    expect(comet(world(earthDry, { view: { ...view, mask: 1 << 2 } })).refusal).toBe(HAND_REFUSAL.gone)
    expect(comet(world(earthDry, { view: { ...view, cut: ZONE_X * 2 } })).refusal).toBe(HAND_REFUSAL.gone)
    expect(comet(world(earthDry, { view: { ...view, forming: 1 << (2 + 8) } })).refusal).toBe(HAND_REFUSAL.gone)
  })
})

describe('the comet on a living world', () => {
  test('surface life above its depth falls: a big rocky world with its own water keeps microbes', () => {
    const entry = living(2, 1, 4, 3)
    const out = comet(world(earthWet, { life: entry }))
    const effect = out.effect as CometEffect
    expect(out.cost).toBe(HAND.cost.reset)
    expect(effect.kind).toBe('reset')
    expect(effect.fall).toEqual({ from: 4, to: 1 })
    expect(effect.life).toEqual({ ...entry, rung: 1, banked: 0, tries: 4 })
    expect(effect.traits).toBe(0)
    expect(out.after).toEqual(out.before)
  })

  test('a small rocky world, and a spec-dry one whose ocean was delivered, are sterilised; an icy one keeps microbes at any mass', () => {
    const small = planet(2, 'rocky', ZONE_X, 0.4, true)
    expect(cometEffect(world(small, { life: living(2, 1, 1) })).fall).toEqual({ from: 1, to: 0 })
    const delivered = cometEffect(world(earthDry, { traits: 1 << 2, life: living(2, 1, 3) }))
    expect(delivered.fall).toEqual({ from: 3, to: 0 })
    expect(delivered.life?.rung).toBe(0)
    const icy = planet(2, 'icy', ZONE_X, 0.3, true)
    expect(comet(world(icy)).before.mode).toBe(1)
    expect(cometEffect(world(icy, { life: living(2, 1, 5) })).fall).toEqual({ from: 5, to: 1 })
  })

  test('microbes that keep their rung are redrawn when stalled, else refused', () => {
    const stuck = microbes(2, true)
    const out = comet(world(earthWet, { life: stuck }))
    const effect = out.effect as CometEffect
    expect(effect.kind).toBe('redraw')
    expect(effect.fall).toBeNull()
    expect(effect.life).toEqual({ ...stuck, banked: 0, tries: stuck.tries + 1 })
    expect(out.cost).toBe(HAND.cost.reset)
    expect(comet(world(earthWet, { life: microbes(2, false) })).refusal).toBe(HAND_REFUSAL.onlyMicrobes)
  })

  test('life under an ice shell is out of reach', () => {
    const shelled = planet(3, 'icy', FAR_X, 1, true)
    expect(comet(world(shelled)).before.cls).toBe('icy-ocean')
    expect(comet(world(shelled, { life: living(3, 2, 1) })).refusal).toBe(HAND_REFUSAL.iceShell)
    expect(comet(world(shelled, { life: living(3, 2, 7) })).refusal).toBe(HAND_REFUSAL.iceShell)
  })

  test('handReset never raises a rung and always re-rolls', () => {
    const entry = living(0, 1, 0, 5)
    expect(handReset(entry, 1)).toEqual({ ...entry, banked: 0, tries: 6 })
    expect(handReset(living(0, 1, 6, 2), 0)).toEqual({ ...living(0, 1, 6, 2), rung: 0, banked: 0, tries: 3 })
  })
})

describe('the depth rule', () => {
  test('tiers on both sides of 0.5 Earth masses, for icy worlds and for delivered oceans', () => {
    expect(cometDepth(planet(0, 'rocky', ZONE_X, 0.49, true), 0)).toBe(0)
    expect(cometDepth(planet(0, 'rocky', ZONE_X, 0.5, true), 0)).toBe(1)
    expect(cometDepth(planet(0, 'rocky', ZONE_X, 3, false), 1)).toBe(0)
    expect(cometDepth(planet(0, 'rocky', ZONE_X, 3, false), 1 << 8)).toBe(1)
    expect(cometDepth(planet(1, 'rocky', ZONE_X, 3, false), 1)).toBe(1)
    expect(cometDepth(planet(0, 'rocky', ZONE_X, 3, true), 1)).toBe(1)
    expect(cometDepth(planet(0, 'icy', ZONE_X, 0.05, true), 0)).toBe(1)
    expect(cometDepth(planet(0, 'icy', ZONE_X, 1, false), 1)).toBe(1)
    expect(cometDepth(planet(0, 'gasGiant', ZONE_X, 300, false), 0)).toBe(0)
  })

  test('climate and the light are not inputs', () => {
    const p = planet(2, 'rocky', ZONE_X, 0.7, true)
    const near = { ...LIGHT, hzInnerAU: LIGHT.hzInnerAU * 0.9 }
    const a = comet(world(p, { life: living(2, 1, 3) }))
    const b = comet(world(p, { life: living(2, 1, 3), climate: withClimateStep(0, 2, -1), view: { ...world(p).view, light: near } }))
    expect((a.effect as CometEffect).fall).toEqual((b.effect as CometEffect).fall)
  })
})

describe('the seam for moons, giants and rogues', () => {
  test('the comet answers not yet for a moon, a rogue, a giant or a slot past the trait word; climate has no target there', () => {
    expect(comet(world(earthWet, { moon: 0 })).refusal).toBe(HAND_REFUSAL.notYet)
    expect(comet(world(earthWet, { rogue: true })).refusal).toBe(HAND_REFUSAL.notYet)
    expect(climate(world(earthWet, { moon: 0 }), 1).refusal).toBe(HAND_REFUSAL.noTarget)
    expect(climate(world(earthWet, { rogue: true }), -1).refusal).toBe(HAND_REFUSAL.noTarget)
    expect(comet(world(planet(2, 'gasGiant', ZONE_X, 300, false))).refusal).toBe(HAND_REFUSAL.notYet)
    expect(comet(world(planet(2, 'subNeptune', ZONE_X, 8, false))).refusal).toBe(HAND_REFUSAL.notYet)
    expect(comet(world(planet(8, 'rocky', ZONE_X, 1, true))).refusal).toBe(HAND_REFUSAL.notYet)
    expect(climate(world(planet(2, 'iceGiant', FAR_X, 15, false)), 1).refusal).toBe(HAND_REFUSAL.noTarget)
    expect(climate(world(planet(9, 'rocky', ZONE_X, 1, true)), 1).refusal).toBe(HAND_REFUSAL.noTarget)
  })
})

function shieldRow(): { row: HazardRow; spec: SystemSpec } {
  const spec = system([planet(0, 'rocky', 0.2, 1, true), planet(1, 'rocky', ZONE_X, 1, false), planet(2, 'icy', FAR_X, 1, true), planet(3, 'gasGiant', 2, 300, false)])
  return { row: buildRow(SEED, SYS, spec), spec }
}

function schedule(over: Partial<HandSchedule> = {}): HandSchedule {
  return { row: shieldRow().row, bornAt: 0, bin: 40, never: 0, time: 40.5, rate: 1, shields: [], ...over }
}

const shield = (w: HandWorld, s: HandSchedule, fromBin?: number) => handOutcome(w, { power: 'shield', schedule: s, fromBin })

describe('the shield', () => {
  const target = shieldRow().spec.planets[1]

  test('its window starts after the lead at the commanded rate and runs HAND.shieldBins bins', () => {
    expect(shieldLead(0)).toBe(1)
    expect(shieldLead(1)).toBe(1)
    expect(shieldLead(64)).toBe(16)
    const out = shield(world(target), schedule())
    const effect = out.effect as ShieldEffect
    expect(out.cost).toBe(HAND.cost.shield)
    expect(effect.fromBin).toBe(41)
    expect(effect.untilBin).toBe(41 + HAND.shieldBins)
    expect(effect.renew).toBe(false)
    expect(effect.waterAtStake).toBe(true)
    expect((shield(world(target), schedule({ rate: 64 })).effect as ShieldEffect).fromBin).toBe(56)
    expect((shield(world(target), schedule(), 47).effect as ShieldEffect).fromBin).toBe(47)
    expect(shield(world(target), schedule(), 39).refusal).toBe(HAND_REFUSAL.late)
  })

  test('it lists the scheduled base hits on its slot, and a forming world may be shielded', () => {
    const s = schedule({ bin: 0, time: 0 })
    const effect = shield(world(target), s).effect as ShieldEffect
    const out = scratchImpacts()
    const expected: { bin: number; tier: ImpactTier }[] = []
    for (let bin = effect.fromBin; bin < effect.untilBin; bin++) {
      const n = impactsInBin(s.row, bin, 0, false, out)
      for (let j = 0; j < n; j++) {
        if (out[j].slot === 1) {
          expected.push({ bin, tier: out[j].tier })
        }
      }
    }
    expect(effect.hits).toEqual(expected)
    expect(expected.length).toBeGreaterThan(3)
    expect(effect.boiling + effect.sterilising).toBe(expected.length)
    expect(scheduledHits({ ...s, never: 1 << 1 }, 1, effect.fromBin, effect.untilBin)).toEqual([])
    const forming = shield(world(target, { view: { ...world(target).view, forming: 1 << 1 } }), s)
    expect(forming.refusal).toBe(HAND_REFUSAL.none)
  })

  test('a live shield renews only in its last quarter; an expired row is no longer live', () => {
    const live: ShieldRow = [1, 30, 30 + HAND.shieldBins, 2, 1]
    expect(shield(world(target), schedule({ shields: [live] })).refusal).toBe(HAND_REFUSAL.shieldStrong)
    const late = schedule({ bin: 110, time: 110.2, shields: [live] })
    const renewed = shield(world(target), late).effect as ShieldEffect
    expect(renewed.renew).toBe(true)
    expect(renewed.fromBin).toBe(111)
    expect((shield(world(target), schedule({ bin: 130, time: 130, shields: [live] })).effect as ShieldEffect).renew).toBe(false)
    expect((shield(world(target), schedule({ shields: [[2, 30, 130, 0, 0]] })).effect as ShieldEffect).renew).toBe(false)
  })

  test('refusals: no target for moons, rogues, giants and slots past the trait word, gone for a lost slot', () => {
    const giant = shieldRow().spec.planets[3]
    expect(shield(world(target, { moon: 1 }), schedule()).refusal).toBe(HAND_REFUSAL.noTarget)
    expect(shield(world(target, { rogue: true }), schedule()).refusal).toBe(HAND_REFUSAL.noTarget)
    expect(shield(world(giant), schedule()).refusal).toBe(HAND_REFUSAL.noTarget)
    expect(shield(world(planet(8, 'rocky', ZONE_X, 1, true)), schedule()).refusal).toBe(HAND_REFUSAL.noTarget)
    expect(shield(world(target, { view: { ...world(target).view, mask: 1 << 1 } }), schedule()).refusal).toBe(HAND_REFUSAL.gone)
  })

  test('foldBins turns away exactly the listed base hits, and showers on the slot too', () => {
    const { spec } = shieldRow()
    const out = scratchImpacts()
    let found: { row: HazardRow; showerBin: number } | undefined
    for (let sysId = 1; sysId < 20_000 && found === undefined; sysId++) {
      const row = buildRow(SEED, sysId, spec)
      for (let bin = 1; bin < 1 + HAND.shieldBins && found === undefined; bin++) {
        const n = impactsInBin(row, bin, 0, true, out)
        for (let j = 0; j < n; j++) {
          if (out[j].shower && out[j].slot === 1) {
            found = { row, showerBin: bin }
          }
        }
      }
    }
    expect(found).toBeDefined()
    const { row, showerBin } = found as { row: HazardRow; showerBin: number }
    for (const shower of [-1, showerBin]) {
      const effect = shield(world(target), schedule({ row, bin: 0, time: 0 })).effect as ShieldEffect
      expect(effect.hits.length).toBeGreaterThan(0)
      const rows: ShieldRow[] = [[1, effect.fromBin, effect.untilBin, 0, 0]]
      const heard: string[] = []
      const blocked: string[] = []
      const free: string[] = []
      const note = (into: string[]): HitHandler => (p, tier, bin, isShower) => into.push(`${p.index}:${bin}:${tier}:${isShower ? 1 : 0}`)
      const shielded: BombardCursor = { bin: 0, traits: 0 }
      const open: BombardCursor = { bin: 0, traits: 0 }
      const skipped: BombardCursor = { bin: 0, traits: 0 }
      foldBins(row, 0, shielded, 300, Infinity, shower, 0, note(heard), { rows, onBlocked: note(blocked) })
      foldBins(row, 0, open, 300, Infinity, shower, 0, note(free), null)
      referenceFold(row, 0, skipped, 300, Infinity, shower, 0, () => undefined, (slot, bin) => slot === 1 && inShieldWindow(effect.fromBin, effect.untilBin, bin))
      expect(blocked.filter((hit) => hit.endsWith(':0'))).toEqual(effect.hits.map((hit) => `1:${hit.bin}:${hit.tier}:0`))
      expect([...heard, ...blocked].sort()).toEqual([...free].sort())
      for (const hit of free) {
        const [slot, bin] = hit.split(':').map(Number)
        expect(slot === 1 && inShieldWindow(effect.fromBin, effect.untilBin, bin)).toBe(blocked.includes(hit))
      }
      expect(shielded).toEqual(skipped)
      expect(blocked.some((hit) => hit.endsWith(':1'))).toBe(shower >= 0)
    }
  })
})

describe('the climate step', () => {
  test('the nibbles pack signed steps per slot, and a step scales the light by 0.94', () => {
    let word = 0
    for (let slot = 0; slot < 8; slot++) {
      for (const k of [-2, -1, 0, 1, 2]) {
        const next = withClimateStep(word, slot, k)
        expect(next).toBeGreaterThanOrEqual(0)
        expect(climateStep(next, slot)).toBe(k)
        for (let other = 0; other < 8; other++) {
          if (other !== slot) {
            expect(climateStep(next, other)).toBe(climateStep(word, other))
          }
        }
      }
      word = withClimateStep(word, slot, slot % 2 === 0 ? -2 : 1)
    }
    expect(fluxOfStep(-1)).toBe(0.94)
    expect(fluxOfStep(-2)).toBe(0.94 * 0.94)
    expect(fluxOfStep(1)).toBe(1 / 0.94)
    expect(fluxOfStep(0)).toBe(1)
  })

  test('a nudged world reads as if at a / sqrt(flux), with the true orbit and tides', () => {
    const p = planet(2, 'rocky', ZONE_X, 1, true)
    const cooler = effectivePlanet(p, 0, withClimateStep(0, 2, -1))
    expect(cooler.flux).toBe(0.94)
    const nudged = planetStateFor(cooler, LIGHT)
    const moved = planetStateFor({ ...p, x: p.x / Math.sqrt(0.94) }, LIGHT)
    expect(nudged.tempK).toBeCloseTo(moved.tempK, 9)
    expect(nudged.cls).toBe(moved.cls)
    expect(nudged.aAU).toBe(planetStateFor(p, LIGHT).aAU)
    expect(nudged.lock).toBe(planetStateFor(p, LIGHT).lock)
    expect(nudged.tempK).toBeLessThan(planetStateFor(p, LIGHT).tempK)
  })

  test('a step is allowed both ways up to two, refused on forming and lost slots', () => {
    const w = world(earthWet)
    const up = climate(w, 1)
    expect(up.refusal).toBe(HAND_REFUSAL.none)
    expect(up.cost).toBe(HAND.cost.climate)
    expect(up.effect).toEqual({ power: 'climate', from: 0, to: 1, climate: withClimateStep(0, 2, 1) })
    const two = withClimateStep(0, 2, 2)
    expect(climate({ ...w, climate: two }, 1).refusal).toBe(HAND_REFUSAL.nudgedTwice)
    expect(climate({ ...w, climate: two }, -1).effect).toEqual({ power: 'climate', from: 2, to: 1, climate: withClimateStep(0, 2, 1) })
    expect(climate({ ...w, climate: withClimateStep(0, 2, -2) }, -1).refusal).toBe(HAND_REFUSAL.nudgedTwice)
    expect(climate(world(earthWet, { view: { ...w.view, forming: 1 << 2 } }), 1).refusal).toBe(HAND_REFUSAL.forming)
    expect(climate(world(earthWet, { view: { ...w.view, mask: 1 << 2 } }), 1).refusal).toBe(HAND_REFUSAL.gone)
  })

  test('a step that would end or switch a living spell is refused; a lifeless one may leave the zone', () => {
    const edgeX = (LIGHT.hzOuterAU * 0.99) / AU_PER_X
    for (const [mass, mode] of [[0.4, 0], [1, 2]] as const) {
      const edge = planet(2, 'rocky', edgeX, mass, true)
      const lifeless = climate(world(edge), -1)
      expect(lifeless.refusal).toBe(HAND_REFUSAL.none)
      expect(lifeless.before.mode).toBe(1)
      expect(lifeless.after.mode).toBe(mode)
      expect(climate(world(edge, { life: living(2, 1, 2) }), -1).refusal).toBe(HAND_REFUSAL.endsLife)
      expect(climate(world(edge, { life: living(2, 1, 2) }), 1).refusal).toBe(HAND_REFUSAL.none)
    }
  })

  test('cooling a world near the zone inner edge lengthens its forecast against the brightening star', () => {
    const inner = planet(2, 'rocky', (LIGHT.hzInnerAU * 1.05) / AU_PER_X, 1, true)
    const host = { mass: GAME_MASS_PER_SUN, pair: null, kind: Kind.Star, ageSeconds: 0 }
    const w = world(inner)
    const now = forecastOf(w, host, 0)
    const cooler = forecastOf(w, host, withClimateStep(0, 2, -1))
    expect(now).toBeGreaterThan(0)
    expect(cooler).toBeGreaterThan(now)
    expect(forecastOf(world(planet(2, 'rocky', FAR_X, 1, false)), host, 0)).toBe(0)
  })
})

describe('climate 0 is today', () => {
  test('effectiveSpec and effectivePlanet keep their objects at climate 0, and the memo keys traits + 65536 x climate', () => {
    for (let sysId = 1; sysId <= 120; sysId++) {
      const spec = systemOfStar(SEED, sysId)
      expect(effectiveSpec(spec, 0, 0)).toBe(spec)
      for (const traits of [0b1, 0b100, 1 << 8, 0b101 | (1 << 10)]) {
        const eff = effectiveSpec(spec, traits, 0)
        expect(effectiveSpec(spec, traits, 0)).toBe(eff)
        spec.planets.forEach((p, k) => {
          const one = effectivePlanet(p, traits, 0)
          expect(eff.planets[k]).toEqual(one)
          expect('flux' in one).toBe(false)
          if (one.wet === p.wet && one.bare !== true) {
            expect(one).toBe(p)
          }
        })
      }
      const word = withClimateStep(0, 7, -1)
      expect(effectiveSpec(spec, 0, word | 0)).toBe(effectiveSpec(spec, 0, word))
      if (spec.planets.some((p) => p.index === 7 && (p.composition === 'rocky' || p.composition === 'icy'))) {
        expect(effectiveSpec(spec, 0, word)).not.toBe(spec)
      }
    }
  })

  test('a planet with no flux, or flux 1, reads exactly as before', () => {
    for (let sysId = 1; sysId <= 200; sysId++) {
      for (const p of systemOfStar(SEED, sysId).planets) {
        expect(planetStateFor({ ...p, flux: 1 }, LIGHT)).toEqual(planetStateFor(p, LIGHT))
      }
    }
  })
})

function referenceFold(row: HazardRow, bornAt: number, cursor: BombardCursor, toBin: number, budget: number, showerBin: number, never: number, onHit: HitHandler, skip: (slot: number, bin: number) => boolean = () => false): number {
  const out = scratchImpacts()
  let steps = 0
  while (cursor.bin < toBin && steps < budget) {
    const bin = cursor.bin
    const n = impactsInBin(row, bin, bornAt, bin === showerBin, out)
    for (let j = 0; j < n; j++) {
      const impact = out[j]
      const p = row.planets.find((candidate) => candidate.index === impact.slot)
      if (p === undefined || ((never >>> p.index) & 1) !== 0 || skip(p.index, bin)) {
        continue
      }
      onHit(p, impact.tier, bin, impact.shower)
      if (!impact.shower) {
        cursor.traits = applyHit(cursor.traits, p, impact.tier, impact.uWater, impact.uBare)
      }
    }
    cursor.bin++
    steps++
  }
  return steps
}

describe('foldBins with no shields is today', () => {
  test('10,000 random folds match the reference loop bin for bin', () => {
    let state = 0x2545f491
    const next = (): number => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state / 4294967296
    }
    let hits = 0
    let bins = 0
    for (let n = 0; n < 10_000; n++) {
      const row = hazardRow(SEED + (n % 7), 1 + Math.floor(next() * 300))
      const bornAt = next() < 0.1 ? -Infinity : Math.floor(next() * 400) - 50
      const from = Math.floor(next() * 3000)
      const toBin = from + 1 + Math.floor(next() * 30)
      const budget = next() < 0.2 ? Math.floor(next() * 10) : Infinity
      const showerBin = next() < 0.3 ? from + Math.floor(next() * (toBin - from)) : -1
      const never = next() < 0.3 ? Math.floor(next() * 256) : 0
      const traits = Math.floor(next() * 65536)
      const a: BombardCursor = { bin: from, traits }
      const b: BombardCursor = { bin: from, traits }
      const heardA: number[] = []
      const heardB: number[] = []
      const shields = next() < 0.5 ? null : { rows: [] as ShieldRow[], onBlocked: null }
      const stepsA = foldBins(row, bornAt, a, toBin, budget, showerBin, never, (p, tier, bin, shower) => heardA.push(p.index, tier, bin, shower ? 1 : 0), shields)
      const stepsB = referenceFold(row, bornAt, b, toBin, budget, showerBin, never, (p, tier, bin, shower) => heardB.push(p.index, tier, bin, shower ? 1 : 0))
      expect(stepsA).toBe(stepsB)
      expect(a).toEqual(b)
      expect(heardA).toEqual(heardB)
      hits += heardA.length / 4
      bins += stepsA
    }
    expect(bins).toBeGreaterThan(50_000)
    expect(hits).toBeGreaterThan(500)
  })
})

describe('outcome keys', () => {
  test('are stable, and sameKey compares them', () => {
    const water = comet(world(earthDry))
    const reset = comet(world(earthWet, { life: living(2, 1, 4, 3) }))
    const redraw = comet(world(earthWet, { life: microbes(2, true) }))
    const refused = comet(world(earthWet, { life: microbes(2, false) }))
    const cooler = climate(world(earthWet, { life: living(2, 1, 3) }), -1)
    const raised = shield(world(shieldRow().spec.planets[1]), schedule({ bin: 0, time: 0 }))
    expect(water.key).toEqual([1, 2, -1, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1, 0, 1, 4, 0, 60])
    expect(reset.key).toEqual([1, 2, -1, 0, 0, 0, 0, 0, 1, 4, 4, 0, 0, 0, 1, 4, 1, 0])
    expect(redraw.key).toEqual([1, 2, -1, 0, 0, 0, 0, 0, 1, 4, 1, 1, 0, 0, 1, 4, 1, 0])
    expect(refused.key).toEqual([1, 2, -1, HAND_REFUSAL.onlyMicrobes])
    expect(cooler.key).toEqual([3, 2, -1, 0, 0, -1, 1, 1, 4, 3])
    expect(raised.key).toEqual([2, 1, -1, 0, 1, 101, 0, 10, 1, 1])
    expect(sameKey(water.key, comet(world(earthDry)).key)).toBe(true)
    expect(sameKey(water.key, comet(world(earthDry, { traits: (1 << 3) | (1 << 11) })).key)).toBe(true)
    expect(sameKey(reset.key, redraw.key)).toBe(false)
    expect(sameKey(refused.key, refused.key.slice(0, 3))).toBe(false)
  })
})
