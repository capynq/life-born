import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import type { SimEvent } from '../src/engine/events'
import type { FeedRecord } from '../src/worker/feed'
import { Effects, effectsFor, EFFECT_TYPE_CAP, FAST_EFFECT_SPEED, type Effect } from '../src/render/effects'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { FeedLog, recordDraft, tierOfRecord, type FeedWorld } from '../src/ui/feedPolicy'
import { say } from '../src/ui/messages'
import { ToastPolicy } from '../src/ui/toastPolicy'
import { starLight, planetState, planetStateFromLight, lightOfLum, generateSystem, planetStateFor } from '../src/systems'
import { systemLight } from '../src/systems/binary'
import { pairDisplayOf, pairKeepsPlanet, equivalentMass, lightMassAt, isDisruption } from '../src/systems/pairDisplay'
import { orbitOf, pairOf, stableRange, keepsPlanet } from '../src/systems/binary'
import { summarizeSystem } from '../src/render/planetOverlay'
import { drawPairCell } from '../src/bench/pairCell'
import { newPairNow, placeDiscs } from '../src/render/pairNow'
import { emptyPlaces } from '../src/systems/pairOrbit'
import { BINARY, TDE } from '../src/config'
import type { PlanetSpec } from '../src/systems/types'

function rec(type: FeedRecord['type'], over: Partial<FeedRecord> = {}): FeedRecord {
  return { type, time: 100, subjectId: 1, otherId: -1, x: 3, y: 4, value: 0, ...over }
}

function world(masses: Record<number, number> = {}): FeedWorld {
  return {
    now: () => 0,
    bodyAt: (id) => ({ x: 0, y: 0, kind: Kind.BlackHole, sysId: id, mass: masses[id] }),
    hostStarOf: () => undefined,
    systemHabitable: () => false,
    galaxyAt: () => undefined,
    galaxyUid: () => undefined,
    designation: () => 'X',
    planetName: () => 'P',
    haloName: () => undefined,
    galaxyNameOfBody: () => undefined,
  }
}

function spec(over: Partial<PlanetSpec> = {}): PlanetSpec {
  return {
    index: 0,
    name: 'T',
    x: 1,
    e: 0,
    omega: 0,
    m0: 0,
    period: 1,
    composition: 'rocky',
    wet: true,
    massEarth: 1,
    radiusEarth: 1,
    moons: [],
    ...over,
  } as PlanetSpec
}

describe('feed tiers for pairs and disruptions', () => {
  test('captures are notable, and a lost habitable world stays critical', () => {
    const w = world({ 12: 100 })
    expect(tierOfRecord(rec('blackHoleCapture', { subjectId: 12, otherId: 10 }), w)).toBe('notable')
    const habitable = { ...world(), systemHabitable: () => true }
    expect(tierOfRecord(rec('planetStripped', { subjectId: 50, value: 1 }), habitable)).toBe('critical')
  })

  test('Type Ia, a broken pair and a nova are routine', () => {
    const w = world()
    expect(tierOfRecord(rec('typeIa', { subjectId: 3 }), w)).toBe('routine')
    expect(tierOfRecord(rec('pairBroken', { subjectId: 3 }), w)).toBe('routine')
    expect(tierOfRecord(rec('nova', { subjectId: 3 }), w)).toBe('routine')
  })

  test('the first nova of each system is notable, the very first is a pinned row, and repeats collapse into one second line', () => {
    const log = new FeedLog()
    const w = world()
    const first = log.push(recordDraft(rec('nova', { subjectId: 7, time: 10 }), w))
    const next = log.push(recordDraft(rec('nova', { subjectId: 7, time: 500 }), w))
    const again = log.push(recordDraft(rec('nova', { subjectId: 7, time: 800 }), w))
    const other = log.push(recordDraft(rec('nova', { subjectId: 8, time: 900 }), w))
    expect(first.tier).toBe('notable')
    expect(first.pinned).toBe(true)
    expect(first.count).toBe(1)
    expect(again.id).toBe(next.id)
    expect(again.count).toBe(2)
    expect(again.text).toBe(say('novaRepeat', 2).text)
    expect(other.tier).toBe('notable')
    expect(log.entries.length).toBe(3)
  })

  test('novae are keyed by system, so two stars of one system share a line', () => {
    const log = new FeedLog()
    const w = world()
    log.push(recordDraft(rec('nova', { subjectId: 7, time: 10, extra: { sysId: 3 } }), w))
    log.push(recordDraft(rec('nova', { subjectId: 7, time: 400, extra: { sysId: 3 } }), w))
    const merged = log.push(recordDraft(rec('nova', { subjectId: 9, time: 900, extra: { sysId: 3 } }), w))
    expect(merged.count).toBe(2)
    expect(merged.text).toBe(say('novaRepeat', 2).text)
    expect(log.entries.length).toBe(2)
  })

  test('a repeat from one system reads as a flare again until another system joins the line', () => {
    const log = new FeedLog()
    const w = world()
    log.push(recordDraft(rec('nova', { subjectId: 7, time: 5 }), w))
    log.push(recordDraft(rec('nova', { subjectId: 7, time: 10 }), w))
    const repeat = log.push(recordDraft(rec('nova', { subjectId: 7, time: 20 }), w))
    expect(repeat.text).toBe('A white dwarf flares again · 2 novae')
    const mixed = log.push(recordDraft(rec('nova', { subjectId: 8, time: 25 }), w))
    expect(mixed.text).toBe(say('novaBurst', 3).text)
    const back = log.push(recordDraft(rec('nova', { subjectId: 7, time: 30 }), w))
    expect(back.count).toBe(4)
    expect(back.text).toBe(say('novaBurst', 4).text)
  })

  test('novae inside one burst window collapse into one counted line, keeping the higher tier', () => {
    const log = new FeedLog()
    const w = world()
    log.push(recordDraft(rec('nova', { subjectId: 6, time: 8 }), w))
    log.push(recordDraft(rec('nova', { subjectId: 7, time: 10 }), w))
    log.push(recordDraft(rec('nova', { subjectId: 8, time: 12 }), w))
    const merged = log.push(recordDraft(rec('nova', { subjectId: 9, time: 13 }), w))
    expect(merged.count).toBe(3)
    expect(merged.tier).toBe('notable')
    expect(merged.text).toBe(say('novaBurst', 3).text)
    expect(log.entries.length).toBe(2)
  })

  test('a routine nova merged into a notable entry does not drop its tier', () => {
    const log = new FeedLog()
    const w = world()
    log.push(recordDraft(rec('nova', { subjectId: 6, time: 5 }), w))
    log.push(recordDraft(rec('nova', { subjectId: 7, time: 10 }), w))
    const second = log.push(recordDraft(rec('nova', { subjectId: 7, time: 11 }), w))
    expect(second.tier).toBe('notable')
    expect(second.count).toBe(2)
  })

  test('a capture is tidal when the hole is light, and reads as a swallow when heavy', () => {
    const light = recordDraft(rec('blackHoleCapture', { subjectId: 12, otherId: 10 }), world({ 12: TDE.hillsMass - 1 }))
    const heavy = recordDraft(rec('blackHoleCapture', { subjectId: 12, otherId: 10 }), world({ 12: TDE.hillsMass + 1 }))
    expect(light.text).toBe(say('tidalDisruption').text)
    expect(heavy.text).toBe(say('blackHoleSwallows').text)
  })

  test('an explicit tidal flag overrides the mass rule', () => {
    const tidal = recordDraft(rec('blackHoleCapture', { subjectId: 12, extra: { tidal: true } }), world({ 12: 9999 }))
    const whole = recordDraft(rec('blackHoleCapture', { subjectId: 12, extra: { tidal: false } }), world({ 12: 1 }))
    expect(tidal.text).toBe(say('tidalDisruption').text)
    expect(whole.text).toBe(say('blackHoleSwallows').text)
  })
})

function makeToasts(): ToastPolicy {
  return new ToastPolicy()
}

function nova(time: number, id = 1): SimEvent {
  return { type: 'nova', time, id, sysId: id, x: 0, y: 0, count: 1, core: 2.3 } as SimEvent
}

function capture(time: number, mass: number, tidal?: boolean): SimEvent {
  const base = { type: 'blackHoleCapture', time, holeId: 9, starId: 4, x: 0, y: 0, mass }
  return (tidal === undefined ? base : { ...base, tidal }) as unknown as SimEvent
}

describe('once-only and limited toasts', () => {
  test('first nova is announced once', () => {
    const t = makeToasts()
    expect(t.onEvent(nova(1), 0).map((m) => m.key)).toEqual(['firstNova'])
    expect(t.onEvent(nova(2), 100)).toEqual([])
  })

  test('the first tidal disruption is announced once, and only for light holes', () => {
    const t = makeToasts()
    expect(t.onEvent(capture(1, 5, undefined), 0, TDE.hillsMass + 5)).toEqual([])
    expect(t.onEvent(capture(2, 5, undefined), 0, TDE.hillsMass - 5).map((m) => m.key)).toEqual(['firstTidal'])
    expect(t.onEvent(capture(3, 5, undefined), 9999, TDE.hillsMass - 5)).toEqual([])
  })

  test('the first binary is announced once from the frame columns', () => {
    const t = makeToasts()
    const none = { count: 3, pairStage: new Uint8Array(3) }
    const some = { count: 3, pairStage: Uint8Array.from([0, 2, 0]) }
    expect(t.onPairs(none)).toEqual([])
    expect(t.onPairs(some).map((m) => m.key)).toEqual(['firstBinary'])
    expect(t.onPairs(some)).toEqual([])
  })

  test('Type Ia is rate limited', () => {
    const t = makeToasts()
    const ia = { type: 'typeIa', time: 0, id: 1, x: 0, y: 0, core: 4 } as unknown as SimEvent
    expect(t.onEvent(ia, 0).length).toBe(1)
    expect(t.onEvent(ia, 1000)).toEqual([])
    expect(t.onEvent(ia, 6000).length).toBe(1)
  })
})

describe('disruption and effect caps', () => {
  test('isDisruption: explicit flag wins, otherwise hole mass below the Hills mass', () => {
    expect(isDisruption(true, 10000)).toBe(true)
    expect(isDisruption(false, 10)).toBe(false)
    expect(isDisruption(undefined, TDE.hillsMass - 1)).toBe(true)
    expect(isDisruption(undefined, TDE.hillsMass)).toBe(false)
    expect(isDisruption(undefined, undefined)).toBe(false)
  })

  test('a disruption effect appears only for light holes, unless flagged', () => {
    expect(effectsFor(capture(0, 5), 0, { fast: false, holeMass: 100 })).toHaveLength(1)
    expect(effectsFor(capture(0, 5), 0, { fast: false, holeMass: 1000 })).toHaveLength(0)
    expect(effectsFor(capture(0, 5, true), 0, { fast: false, holeMass: 1000 })).toHaveLength(1)
  })

  test('above the fast speed a nova or a disruption shortens to the flash only', () => {
    expect(FAST_EFFECT_SPEED).toBe(16)
    const fast = { fast: true, holeMass: 100 }
    const [novaFast] = effectsFor(nova(0), 0, fast) as Extract<Effect, { kind: 'nova' }>[]
    expect(novaFast.shellWorld).toBe(0)
    expect(novaFast.duration).toBeLessThan(1)
    const [disruptFast] = effectsFor(capture(0, 5), 0, fast) as Extract<Effect, { kind: 'disruption' }>[]
    expect(disruptFast.duration).toBeLessThan(1)
  })

  test('at most six of each limited kind are alive, and the cap is kept', () => {
    const fx = new Effects()
    for (let i = 0; i < 10; i++) {
      for (const e of effectsFor(nova(i, i + 1), i)) {
        fx.add(e)
      }
    }
    const novas = fx.list.filter((e) => e.kind === 'nova')
    expect(novas.length).toBe(EFFECT_TYPE_CAP)
    expect(novas[0].born).toBe(4)
    expect(fx.list.length).toBeLessThanOrEqual(32)
  })

  test('the nova brightens its star and the shell then expands', () => {
    const cam = new Camera()
    cam.setView(64, 64)
    cam.zoom = 8
    const fx = new Effects()
    fx.add({ kind: 'nova', x: 0, y: 0, born: 0, duration: 20, shellWorld: 3 })
    const early = new Framebuffer(64, 64)
    fx.draw(early, cam, 0.2)
    const plain = new Framebuffer(64, 64)
    new Effects().draw(plain, cam, 0.2)
    const sum = (fb: Framebuffer): number => fb.pixels.reduce((a, b) => a + b, 0)
    expect(sum(early)).toBeGreaterThanOrEqual(sum(plain))
    const fbShell = new Framebuffer(64, 64)
    fx.draw(fbShell, cam, 8)
    expect(fbShell.pixels.some((v) => v !== 0)).toBe(true)
  })

  test('a Type Ia flash is white', () => {
    const cam = new Camera()
    cam.setView(64, 64)
    const fx = new Effects()
    fx.add({ kind: 'death', x: 0, y: 0, born: 0, duration: 7, shape: 'ia', seed: 3, mass: 6, bodyId: -1, fast: false })
    fx.update(0.15)
    const fb = new Framebuffer(64, 64)
    fx.draw(fb, cam, 0.15)
    const cx = Math.round(cam.worldToScreenX(0))
    const cy = Math.round(cam.worldToScreenY(0))
    expect(fb.get(cx, cy)).toBe(C.white)
  })
})

describe('systemLight call sites', () => {
  test('a single star keeps the existing mass-taking outputs exactly', () => {
    const p = spec({ x: 1.2, composition: 'rocky', wet: true, massEarth: 1 })
    for (const mass of [0.01, 1, 3, 12, 30, 60, 720, 5000]) {
      const light = starLight(mass)
      expect(systemLight(mass, 0, 'wide', 'single')).toBe(light.lum)
      expect(lightOfLum(light.lum)).toEqual(light)
      expect(planetStateFromLight(p, light.lum)).toEqual(planetStateFor(p, light))
      expect(planetState(p, mass)).toEqual(planetStateFor(p, light))
    }
  })

  test('a pair uses the summed light for its habitable zone', () => {
    const lum = systemLight(12, 12, 'close', 'pair')
    expect(lum).toBeCloseTo(2 * starLight(12).lum, 9)
    const eq = equivalentMass(lum)
    expect(starLight(eq).lum).toBeCloseTo(lum, 9)
    expect(planetStateFromLight(spec({ x: 1 }), lum).aAU).toBeCloseTo(planetStateFor(spec({ x: 1 }), starLight(eq)).aAU, 9)
  })

  test('a single star row reads its body mass, a pair reads its equivalent mass', () => {
    const view = { pairStage: Uint8Array.from([0, 1]), pairMassA: Float32Array.from([0, 12]), pairMassB: Float32Array.from([0, 12]), pairSep: Float32Array.from([0, 0.05]) }
    expect(lightMassAt(2, view, 0, 5, 40)).toBe(40)
    const closeId = Array.from({ length: 400 }, (_, k) => k + 1).find((id) => {
      const pair = pairOf(2, id, 12)
      return pair.binary && pair.regime === 'close'
    })
    if (closeId === undefined) {
      throw new Error('no close pair among the first 400 ids of seed 2')
    }
    expect(lightMassAt(2, view, 1, closeId, 24)).toBeCloseTo(equivalentMass(2 * starLight(12).lum), 6)
  })

  test('a planet summary of a pair skips the planets the pair could never hold', () => {
    const star = generateSystem(3)
    const pair = pairDisplayOf(3, 7, 1, 12, 12, 0.05)
    expect(pair).not.toBeNull()
    const ok = summarizeSystem(star, 12, 0, 0, null)
    const withPair = summarizeSystem(star, 12, 0, 0, pair)
    expect(withPair.planets).toBeLessThanOrEqual(ok.planets)
  })
})

describe('pair model helpers', () => {
  test('orbitOf reproduces the orbit pairOf reports for a true pair', () => {
    for (let id = 1; id < 400; id++) {
      const orbit = orbitOf(11, id)
      const pair = pairOf(11, id, 500)
      if (pair.binary) {
        expect(pair.a0).toBe(orbit.a0)
        expect(pair.e).toBe(orbit.e)
        expect(pair.regime).toBe(orbit.regime)
      }
    }
  })

  test('pairDisplayOf is null for a single star, and carries the orbit for a pair', () => {
    expect(pairDisplayOf(1, 2, 0, 12, 0, 0)).toBeNull()
    const d = pairDisplayOf(1, 2, 3, 12, 6, 0.05)
    expect(d).not.toBeNull()
    expect(d?.stage).toBe('wdStar')
    expect(d?.lum).toBeCloseTo(systemLight(12, 6, d?.regime ?? 'wide', 'wdStar'), 9)
  })

  test('the stable range hides close-pair planets inside the circumbinary limit', () => {
    const range = stableRange(0.05, 0, 'close')
    expect(keepsPlanet(range, 0.05)).toBe(false)
    expect(keepsPlanet(range, 0.5)).toBe(true)
    const d = { regime: 'close', stage: 'pair', mA: 12, mB: 12, sep: 0.05, lum: 1, lightMass: 12, a0: 0.05, e: 0, omega: 0, m0: 0 } as const
    expect(pairKeepsPlanet({ ...d }, spec({ x: 0.01 }))).toBe(false)
    expect(pairKeepsPlanet({ ...d }, spec({ x: 0.5 }))).toBe(true)
  })

  test('close suns sit on opposite sides of the centre, weighted by mass', () => {
    const pair = { regime: 'close', stage: 'pair', mA: 12, mB: 4, sep: 0.1, lum: 1, lightMass: 12, a0: 0.05, e: 0, omega: 0, m0: 0 } as const
    const p = placeDiscs(newPairNow(7, pair, 0, true), 200, { a: 2, b: 2, giant: false }, { a: 0, b: 0 }, emptyPlaces())
    expect(12 * p.ax + 4 * p.bx).toBeCloseTo(0, 6)
    expect(Math.hypot(p.ax - p.bx, p.ay - p.by)).toBeCloseTo(0.1, 6)
  })

  test('two suns are drawn at the close-pair points', () => {
    const pair = pairDisplayOf(1, 2, 1, 12, 12, 0.05)
    if (pair === null) {
      throw new Error('expected a pair')
    }
    const fb = new Framebuffer(120, 120)
    drawPairCell(fb, 60, 60, 400, { ...pair, regime: 'close' }, 2, 0, 0)
    const lit = fb.pixels.reduce((a, b) => a + (b === 0 ? 0 : 1), 0)
    expect(lit).toBeGreaterThan(2)
  })

  test('the constants the page relies on match the model', () => {
    expect(BINARY.separation.close.max).toBeLessThan(BINARY.separation.mid.min)
  })
})
