import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { deserialize } from 'node:v8'
import { HandWiring, type HandWiringDeps } from '../src/app/handWiring'
import { afterPlanetOf, barViewOf, rowShown, type HandStateView, type HandWorldFacts } from '../src/app/handView'
import { WorldLookup } from '../src/app/worldLookup'
import type { HandKey } from '../src/app/handControl'
import type { HandPreview } from '../src/features/hand/preview'
import { handPreview } from '../src/features/hand'
import { HAND_MISS } from '../src/features/hand/types'
import { Kind } from '../src/sim/bodies'
import { hostTraits, systemOfStar } from '../src/systems'
import { RESPONSE, TRAIT_SLOTS } from '../src/systems/bombardment'
import { planetStateFor } from '../src/systems/classify'
import { HAND_REFUSAL } from '../src/systems/hand'
import { hostClimate } from '../src/systems/handRows'
import { specFor } from '../src/systems/specMemo'
import type { SaveRecord } from '../src/save/format'
import { readUniverseFile, writeUniverseFile } from '../src/save/universeFile'
import { NOT_ENOUGH_SPARKS, REFUSAL_LINE, refusalLine } from '../src/ui/handText'
import { indexOfId } from '../src/ui/selection'
import { allocateFrame, fillFrame } from '../src/worker/frameData'
import type { FrameData } from '../src/worker/protocol'
import { findPower } from './helpers/handPowers'
import { FIXTURE_MINDS, openSave } from './helpers/civSim'

/* The hand row's words and pictures (LB-8 page): a short line for every refusal and miss; the page's after-picture of a comet's water and a climate step has the class the sim's preview says; the row shows only for a rocky or icy planet of a star or a white dwarf, never for a star card, a moon, a giant or a remnant; and `page.hand` rides a universe file both ways. */

const TIMEOUT = 300_000

describe('the hand words', () => {
  test('every refusal and miss code has a short mixed-case line', () => {
    const codes = [...Object.values(HAND_REFUSAL).filter((code) => code !== HAND_REFUSAL.none), ...Object.values(HAND_MISS)]
    for (const code of codes) {
      const line = REFUSAL_LINE[code]
      expect(line).toBeDefined()
      expect(refusalLine(code)).toBe(line)
      expect(line.length).toBeLessThanOrEqual(52)
      expect(line).not.toBe(line.toUpperCase())
      expect(line[0]).toBe(line[0].toUpperCase())
    }
    expect(new Set(codes.map((code) => REFUSAL_LINE[code])).size).toBe(codes.length)
    expect(NOT_ENOUGH_SPARKS).toBe('Not enough sparks')
  })
})

function frameOf(host: ReturnType<typeof openSave>): FrameData {
  const frame = allocateFrame(host.region.bodies.count + 16)
  fillFrame(host.region, frame)
  return frame
}

function lookupOf(seed: number, frame: FrameData): WorldLookup {
  return new WorldLookup({ seed, client: { latest: frame }, naming: { hostSpecOf: (sysId) => systemOfStar(seed, sysId) }, names: { recordOfBody: () => undefined }, galaxies: { galaxyNameOfBody: () => undefined }, rogueCauses: { get: () => undefined } })
}

function wiring(seed: number, frame: FrameData, over: Partial<HandWiringDeps> = {}): HandWiring {
  const lookup = lookupOf(seed, frame)
  const deps: HandWiringDeps = {
    seed,
    client: { command: () => {}, handPreview: () => {}, onHandPreview: null },
    restored: undefined,
    resumed: false,
    log: { entries: [] },
    saved: { planetSaved: () => false, rows: [] },
    life: { aliveRows: [], rowOf: () => undefined },
    civs: { civs: new Map() },
    lookup: { hostLightOf: lookup.hostLightOf, hostSpecOf: (sysId) => systemOfStar(seed, sysId), systemIdOfBody: (id) => id },
    emblemOf: () => '',
    planetName: () => 'World',
    toasts: { push: () => {} },
    paused: () => false,
    ...over,
  }
  return new HandWiring(deps)
}

describe('the page reads the hand as the sim does', () => {
  test(
    "the after-picture of a comet's water and of a climate step has the preview's class",
    () => {
      const host = openSave(FIXTURE_MINDS)
      const { region } = host
      const frame = frameOf(host)
      const hand = wiring(region.seed, frame)
      const water = findPower(host, 'comet', [0], (p) => p.refusal === 0 && p.comet?.kind === 'water' && p.before.cls !== p.after.cls)
      const step = findPower(host, 'climate', [-1, 1], (p) => p.refusal === 0 && p.before.cls !== p.after.cls)
      const cases: [HandKey, typeof water][] = [
        ['comet', water],
        [step?.arg === 1 ? 'warmer' : 'cooler', step],
      ]
      let checked = 0
      for (const [key, found] of cases) {
        if (found === null) {
          continue
        }
        const index = indexOfId(frame.id, frame.count, found.target.hostId)
        const facts = hand.factsOf(frame, index, found.target.slot)
        expect(facts).not.toBeNull()
        if (facts === null) {
          continue
        }
        expect(planetStateFor(afterPlanetOf(facts, key, found.preview.comet?.kind ?? null), facts.light).cls as string).toBe(found.preview.after.cls ?? '')
        checked++
      }
      expect(checked).toBeGreaterThan(0)
    },
    TIMEOUT,
  )

  test(
    'the row shows for a rocky or icy planet of a star, and never for a star card, a moon, a giant or a remnant',
    () => {
      const host = openSave(FIXTURE_MINDS)
      const { region } = host
      const frame = frameOf(host)
      const hand = wiring(region.seed, frame)
      const seen = { rocky: 0, giant: 0, remnant: 0, starCard: 0 }
      for (let i = 0; i < frame.count; i++) {
        const kind = frame.kind[i]
        if (kind === Kind.BlackHole || kind === Kind.NeutronStar) {
          expect(hand.factsOf(frame, i, 0)).toBeNull()
          expect(hand.cardOf(frame, i, 0).bar).toBeNull()
          seen.remnant++
          continue
        }
        if (kind !== Kind.Star || seen.rocky > 20) {
          continue
        }
        expect(hand.cardOf(frame, i, null)).toEqual({ bar: null, mark: null })
        expect(hand.control.current).toBeNull()
        seen.starCard++
        const sysId = frame.id[i]
        for (const planet of specFor(region.seed, sysId).planets) {
          const facts = hand.factsOf(frame, i, planet.index)
          if (!RESPONSE[planet.composition].target || planet.index >= TRAIT_SLOTS) {
            expect(facts).toBeNull()
            seen.giant++
            const sim = handPreview(region, 1, 'comet', { hostId: frame.id[i], sysId, slot: planet.index, moon: -1 }, 0, 2)
            expect([HAND_REFUSAL.notYet, HAND_REFUSAL.noTarget, HAND_REFUSAL.gone]).toContain(sim.refusal as 1 | 2 | 3)
          } else {
            expect(facts).not.toBeNull()
            expect(facts?.traits).toBe(hostTraits(frame, i))
            expect(facts?.climate).toBe(hostClimate(frame, i))
            hand.cardOf(frame, i, planet.index)
            expect(hand.control.current).toEqual({ hostId: frame.id[i], sysId, slot: planet.index })
            seen.rocky++
          }
        }
      }
      expect(seen.rocky).toBeGreaterThan(0)
      expect(seen.giant).toBeGreaterThan(0)
      expect(seen.starCard).toBeGreaterThan(0)
    },
    TIMEOUT,
  )
})

function verdict(refusal: number, cost = 2): HandPreview {
  return { seq: 1, power: 'comet', refusal, key: [], cost, before: { cls: 'desert', mode: 0 }, after: { cls: 'ocean', mode: 1 }, comet: { kind: 'water', fallFrom: 0, fallTo: 0 }, shield: null, forecast: [0, 0], civ: null, waits: -1 }
}

describe('the row and its buttons', () => {
  const facts: HandWorldFacts = {
    planet: { index: 1, composition: 'rocky' } as HandWorldFacts['planet'],
    traits: 0,
    climate: 0,
    light: { luminosity: 1, massSolar: 1 } as unknown as HandWorldFacts['light'],
    life: undefined,
    hand: undefined,
    time: 100,
  }
  const names = { civTitle: () => 'The Kelani', civEmblem: () => '', seatName: () => 'Kel b' }
  const state = (budget: number, verdicts: Partial<Record<HandKey, HandPreview>>): HandStateView => ({ budget, stage: 'closed', open: null, paused: false, verdictOf: (key) => verdicts[key] })

  test('no row until the verdicts come, nor where every power answers not here', () => {
    expect(rowShown(state(5, {}))).toBe(false)
    const none = verdict(HAND_REFUSAL.notYet)
    expect(rowShown(state(5, { comet: none, shield: none, warmer: none, cooler: none }))).toBe(false)
    expect(barViewOf(state(5, { comet: none, shield: none, warmer: none, cooler: none }), facts, names)).toBeNull()
    expect(rowShown(state(5, { comet: verdict(0), shield: none, warmer: none, cooler: none }))).toBe(true)
  })

  test('a refused or unaffordable power is dimmed with its reason', () => {
    const view = barViewOf(state(1, { comet: verdict(0, 2), shield: verdict(0, 1), warmer: verdict(HAND_REFUSAL.nudgedTwice), cooler: verdict(HAND_REFUSAL.endsLife) }), facts, names)
    expect(view?.budget).toBe(1)
    const byKey = Object.fromEntries((view?.buttons ?? []).map((b) => [b.key, b]))
    expect(byKey.comet.off).toBe(true)
    expect(byKey.comet.tip.startsWith(NOT_ENOUGH_SPARKS)).toBe(true)
    expect(byKey.shield.off).toBe(false)
    expect(byKey.warmer.off).toBe(true)
    expect(byKey.warmer.tip).toBe(REFUSAL_LINE[HAND_REFUSAL.nudgedTwice])
    expect(byKey.cooler.tip).toBe(REFUSAL_LINE[HAND_REFUSAL.endsLife])
    expect(view?.chips).toEqual([])
    expect(view?.preview).toBeNull()
  })
})

describe('a resumed save without the hand record is seeded once', () => {
  test(
    'the life of the worlds saved at load, the saved civs and the Story firsts; nothing saved later',
    () => {
      const host = openSave(FIXTURE_MINDS)
      const frame = frameOf(host)
      const stars = [...frame.kind.subarray(0, frame.count).keys()].filter((i) => frame.kind[i] === Kind.Star).map((i) => frame.id[i])
      const star = stars[0]
      const other = stars[stars.length - 1]
      const rows: { kind: string; id: number; planet?: number }[] = [{ kind: 'planet', id: star, planet: 1 }]
      const life = (hostId: number, rung: number) => ({ hostId, slot: 1, mode: 1, rung, cause: 0, since: 0, endedAt: -1 }) as never
      const aliveRows = [life(star, 7), life(other, 3)]
      const civMap = new Map([[1, { id: 1, flags: 1, tpMask: 0b101 }], [2, { id: 2, flags: 0, tpMask: 0b11 }]]) as never as Map<number, { id: number; flags: number; tpMask: number }>
      const hand = wiring(host.region.seed, frame, {
        civs: { civs: civMap } as never,
        resumed: true,
        saved: { planetSaved: (sysId, planet) => rows.some((r) => r.id === sysId && r.planet === planet), rows },
        life: { aliveRows, rowOf: () => undefined },
        log: { entries: [{ pinned: true, pin: 'firstLife' } as never] },
      })
      hand.observe(frame, 0)
      expect([...hand.earn.earned].sort()).toEqual(['first:firstLife', `life:${star}.1`, `minds:${star}.1`, 'tp:1.0', 'tp:1.2'])
      rows.push({ kind: 'planet', id: other, planet: 1 })
      civMap.set(2, { id: 2, flags: 1, tpMask: 0b11 })
      hand.observe(frame, 20000)
      expect(hand.earn.seeding).toBe(false)
      expect(hand.earn.has(`life:${other}.1`)).toBe(false)
      expect(hand.earn.has('tp:2.0')).toBe(false)
      expect(hand.exportState()?.earned.length).toBe(5)
      const fresh = wiring(host.region.seed, frame, { resumed: true, restored: { earned: ['first:firstLife'] }, saved: { planetSaved: () => true, rows }, life: { aliveRows, rowOf: () => undefined } })
      fresh.observe(frame, 0)
      expect(fresh.earn.earned).toEqual(['first:firstLife'])
    },
    TIMEOUT,
  )
})

describe('the one hand toast', () => {
  test(
    'a shield that held on a saved world: the first read primes, a rise in spared toasts once, an unsaved world never',
    () => {
      const host = openSave(FIXTURE_MINDS)
      const frame = frameOf(host)
      const stars = [...frame.kind.subarray(0, frame.count).keys()].filter((i) => frame.kind[i] === Kind.Star).map((i) => frame.id[i])
      const [mine, other] = [stars[0], stars[1]]
      const pushed: string[] = []
      const hand = wiring(host.region.seed, frame, { saved: { planetSaved: (sysId, planet) => sysId === mine && planet === 1, rows: [] }, toasts: { push: (batch) => pushed.push(...batch.map((m) => m.key)) } })
      const rows = (spared: number, otherSpared: number): Float64Array => Float64Array.from([1, 0, 0, 0, mine, 1, 1, -1, 10, 110, spared, spared, 0, other, 1, 1, -1, 10, 110, otherSpared, otherSpared, 0])
      const at = (spared: number, otherSpared: number): FrameData => ({ ...frame, hand: rows(spared, otherSpared) })
      hand.observe(at(1, 1), 0)
      expect(pushed).toEqual([])
      hand.observe(at(1, 1), 16)
      expect(pushed).toEqual([])
      hand.observe(at(2, 3), 32)
      expect(pushed).toEqual(['savedWorldShieldHeld'])
      hand.observe(at(2, 3), 48)
      expect(pushed).toEqual(['savedWorldShieldHeld'])
    },
    TIMEOUT,
  )
})

describe('page.hand in a save', () => {
  test('rides a universe file both ways, and a save made before any deed has none', async () => {
    const fixture = deserialize(gunzipSync(readFileSync(new URL('./fixtures/save-seed2.600.v8.gz', import.meta.url).pathname))) as SaveRecord
    expect(fixture.page.hand).toBeUndefined()
    const record: SaveRecord = { ...fixture, page: { ...fixture.page, hand: { earned: ['first:firstLife', 'life:5.2', 'minds:5.2', 'tp:3.0'] } } }
    const back = await readUniverseFile(await writeUniverseFile(record))
    expect(back.page.hand).toEqual({ earned: ['first:firstLife', 'life:5.2', 'minds:5.2', 'tp:3.0'] })
  })
})
