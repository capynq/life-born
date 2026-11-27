import { describe, expect, test } from 'bun:test'
import { SelectionControl, type SelectionControlDeps } from '../src/app/selectionControl'
import { WorldLookup, type WorldLookupDeps } from '../src/app/worldLookup'
import { ART_SCALE } from '../src/config'
import { Camera } from '../src/render/camera'
import { pickTarget, type PickView } from '../src/render/pick'
import { HabitabilityCache, summarizeStar, type StarFrame } from '../src/render/planetOverlay'
import { drawFormingRings } from '../src/render/planetDust'
import { planetAnchorInto } from '../src/render/planets'
import { Framebuffer } from '../src/render/framebuffer'
import { Kind } from '../src/sim/bodies'
import { countPlanetsAndMoons, formedPlanets, formingCount, formsAt, slotStatus, systemOfStar, visibleSpec, type SystemSpec } from '../src/systems'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { systemSummary } from '../src/ui/describePlanet'
import { legendFor, lostSlotStatus, slotStyleFor, slotTooltip } from '../src/ui/planetStrip'
import { Selection } from '../src/ui/selection'
import { formingNote, systemHistory } from '../src/ui/systemHistory'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { allocateFrame } from '../src/worker/frameData'
import type { FrameData } from '../src/worker/protocol'

const SEED = 4
const TIME = 3

function systemWith(min: number): { id: number; spec: SystemSpec } {
  for (let id = 1; id < 5000; id++) {
    const spec = systemOfStar(SEED, id)
    if (spec.planets.length >= min) {
      return { id, spec }
    }
  }
  throw new Error('no system')
}

function frameWithStar(id: number, forming: number, age = 0.5): FrameData {
  const frame = allocateFrame(4)
  frame.count = 1
  frame.id[0] = id
  frame.kind[0] = Kind.Star
  frame.mass[0] = GAME_MASS_PER_SUN
  frame.sysId[0] = id
  frame.sysForming[0] = forming
  frame.age[0] = age
  frame.radius[0] = 0.0001
  return frame
}

describe('slotStatus', () => {
  const { spec } = systemWith(3)
  const [a, b] = spec.planets

  test('a forming bit makes a slot forming and the others stay present', () => {
    expect(slotStatus(a, 0, 0, 1 << a.index)).toBe('forming')
    expect(slotStatus(b, 0, 0, 1 << a.index)).toBeNull()
    expect(slotStatus(a, 0, 0, 0)).toBeNull()
  })

  test('a lost slot reads as lost even if its forming bit is set', () => {
    expect(slotStatus(a, 1 << a.index, 0, 1 << a.index)).toBe('stripped')
    expect(slotStatus(a, 0, a.x + 1, 1 << a.index)).toBe('engulfed')
  })

  test('visibleSpec drops forming slots, the counts follow, and the formed list keeps lost slots', () => {
    const bits = 1 << a.index
    const shown = visibleSpec(spec, 0, 0, undefined, bits)
    expect(shown.planets).toHaveLength(spec.planets.length - 1)
    expect(shown.planets.includes(a)).toBe(false)
    expect(visibleSpec(spec, 0, 0)).toBe(spec)
    expect(formingCount(spec.planets, bits)).toBe(1)
    expect(formedPlanets(spec.planets, bits)).toHaveLength(spec.planets.length - 1)
    expect(formedPlanets(spec.planets, 0)).toBe(spec.planets)
  })

  test('the strip reads a forming condition as the forming status, dashed and not pickable', () => {
    expect(lostSlotStatus('forming', undefined, false)).toBe('forming')
    expect(slotStyleFor('forming')).toEqual({ filled: false, cross: false, note: 'forming' })
    expect(legendFor(['present', 'forming'])).toBe('dashed = forming')
    expect(legendFor(['present', 'lost', 'forming'])).toBe('× lost · hollow = rogue · dashed = forming')
    expect(legendFor(['present', 'present'])).toBe('')
    expect(slotTooltip('x b', { cls: 'barren', tempK: 300 }, 'forming')).toContain('forming')
  })
})

describe('a forming slot cannot be reached', () => {
  const { id, spec } = systemWith(3)
  const slot = spec.planets[0]
  const bits = 1 << slot.index

  test('it is not counted by the HUD totals', () => {
    const source = { count: 1, kind: [Kind.Star], id: [id], sysId: [id], sysForming: [bits] }
    const formed = countPlanetsAndMoons({ ...source, sysForming: [0] }, SEED)
    const young = countPlanetsAndMoons(source, SEED)
    expect(young.planets).toBe(formed.planets - 1)
    expect(young.moons).toBe(formed.moons - slot.moons.length)
  })

  test('it cannot be picked', () => {
    const camera = new Camera()
    camera.setView(400, 300)
    camera.zoom = 80
    const view = (forming: number): PickView => ({ count: 1, id: [id], kind: [Kind.Star], x: [0], y: [0], radius: [0.0001], flags: [0], sysId: [id], sysForming: [forming] })
    const anchor = planetAnchorInto({ x: 0, y: 0 }, camera.worldToScreenX(0), camera.worldToScreenY(0), camera.zoom, slot, TIME)
    expect(pickTarget(view(0), camera, anchor.x, anchor.y, TIME, SEED)).toEqual({ kind: 'planet', starIndex: 0, starId: id, planetIndex: slot.index })
    const hit = pickTarget(view(bits), camera, anchor.x, anchor.y, TIME, SEED)
    expect(hit === null || hit.kind !== 'planet' || hit.planetIndex !== slot.index).toBe(true)
  })

  test('it cannot be selected, so it cannot be bookmarked or followed either', () => {
    const frame = frameWithStar(id, bits)
    const selection = new Selection()
    const galaxyWatch = { drop() {}, select() {}, sel: null }
    const deps = {
      model: selection,
      galaxyWatch,
      milestones: { markDone() {} },
      lookup: { systemAround: () => spec },
      names: { endingOf: () => undefined },
      client: { latest: frame },
      now: () => 0,
    } as unknown as SelectionControlDeps
    const selector = new SelectionControl(deps)
    selector.selectPlanet(id, slot.index, slot.name)
    expect(selector.planet).toBeNull()
    expect(selection.id).toBeNull()
    selector.selectMoon(id, slot.index, 0)
    expect(selector.planet).toBeNull()
    const other = spec.planets[1]
    selector.selectPlanet(id, other.index, other.name)
    expect(selector.planet?.index).toBe(other.index)
    expect(selection.id).toBe(id)
    frame.sysForming[0] = 0
    selector.selectPlanet(id, slot.index, slot.name)
    expect(selector.planet?.index).toBe(slot.index)
  })

  test('Next world never offers it, and the habitable cache follows the bits', () => {
    let found: { id: number; best: number } | null = null
    for (let star = 1; star < 4000 && found === null; star++) {
      const summary = summarizeStar(SEED, star, GAME_MASS_PER_SUN)
      if (summary.habitable > 0) {
        found = { id: star, best: summary.bestIndex }
      }
    }
    expect(found).not.toBeNull()
    const star = found as { id: number; best: number }
    const frame = frameWithStar(star.id, 1 << star.best)
    const cache = new HabitabilityCache((_id, mass, sysId, mask, cut, pair, forming) => summarizeStar(SEED, sysId, mass, mask, cut, pair, forming))
    cache.refresh(frame as unknown as StarFrame, 0, true)
    const out: { id: number; bestIndex: number; x: number; y: number }[] = []
    expect(cache.worlds(frame as unknown as StarFrame, out).filter((w) => w.id === star.id && w.bestIndex === star.best)).toHaveLength(0)
    frame.sysForming[0] = 0
    cache.refresh(frame as unknown as StarFrame, 2000, true)
    expect(cache.worlds(frame as unknown as StarFrame, out).some((w) => w.id === star.id && w.bestIndex === star.best)).toBe(true)
  })
})

describe('the card for a young star', () => {
  const { id, spec } = systemWith(4)
  const giantFirst = spec.planets.find((p) => p.composition === 'gasGiant' || p.composition === 'iceGiant') ?? spec.planets[0]

  function lookupFor(frame: FrameData): WorldLookup {
    return new WorldLookup({ seed: SEED, client: { latest: frame }, rogueCauses: { get: () => undefined } } as unknown as WorldLookupDeps)
  }

  test('the strip marks forming slots, gives each a tooltip note and writes the history line', () => {
    const bits = spec.planets.reduce((all, p) => all | (1 << p.index), 0)
    const frame = frameWithStar(id, bits, 0.5)
    const strip = lookupFor(frame).siblingStrip(frame, 0, spec, id, 0, 0)
    expect(strip.statuses?.every((status) => status === 'forming')).toBe(true)
    expect(strip.notes?.[0]).toMatch(/^forming · about \d+ Myr to go$/)
    expect(strip.history).not.toContain('Born')
    expect(strip.history).toContain(' by ')
  })

  test('the forming note counts from the record birth, not the body age', () => {
    const bits = 1 << giantFirst.index
    const born = frameWithStar(id, bits, 1e6)
    born.time = 50
    born.sysBornAt[0] = 49.9
    const expected = formingNote(SEED, id, giantFirst, 0.1)
    expect(expected).not.toBe(formingNote(SEED, id, giantFirst, 1e6))
    expect(lookupFor(born).siblingStrip(born, 0, spec, id, 0, 0).notes?.[spec.planets.indexOf(giantFirst)]).toBe(expected)
  })

  test('the summary names the forming slots instead of counting them as lost', () => {
    expect(systemSummary(spec, [], spec.planets.length)).toBe(`No planets yet · ${spec.planets.length} forming`)
    expect(systemSummary(spec, [], 0)).toBe(`Planets 0 left of ${spec.planets.length} · all lost`)
  })

  test('the history is derived from the rule: giants and rocky worlds by their latest slot', () => {
    const line = systemHistory({ worldSeed: SEED, sysId: id, planets: spec.planets, lost: 2 })
    expect(line).not.toContain('Born')
    expect(line?.endsWith('2 worlds lost')).toBe(true)
    const giants = spec.planets.filter((p) => p.composition === 'gasGiant' || p.composition === 'iceGiant')
    if (giants.length > 0) {
      const latest = Math.max(...giants.map((p) => formsAt(SEED, id, p))) * YEARS_PER_GAME_SECOND / 1e6
      expect(line).toContain(`giants by ${Math.max(1, Math.round(latest))} Myr`)
    }
    expect(systemHistory({ worldSeed: SEED, sysId: id, planets: [], lost: 0 })).toBeUndefined()
    expect(formingNote(SEED, id, giantFirst, 1e9)).toBe('forming · about 1 Myr to go')
  })

  test('a slot that never formed reads as absent: no strip slot, no count, no lost mention', () => {
    const never = 1 << 1
    const word = never << 8
    const frame = frameWithStar(id, word, 0.5)
    expect(slotStatus(spec.planets[1], 1 << 1, 0, word)).toBe('never')
    const strip = lookupFor(frame).siblingStrip(frame, 0, spec, id, 1 << 1, 0)
    expect(strip.planets.length).toBe(spec.planets.length - 1)
    expect(strip.planets.some((p) => p.index === 1)).toBe(false)
    expect(strip.statuses?.some((status) => status === 'stripped' || status === 'engulfed')).toBe(false)
    expect(strip.history).not.toContain('lost')
    expect(formedPlanets(spec.planets, word).length).toBe(spec.planets.length - 1)
    expect(visibleSpec(spec, 1 << 1, 0, undefined, word).planets.some((p) => p.index === 1)).toBe(false)
    expect(systemSummary({ ...spec, planets: spec.planets.filter((p) => p.index !== 1) }, [], 0)).toContain(`Planets 0 left of ${spec.planets.length - 1}`)
  })
})

describe('the dust ring', () => {
  test('draws dim specks only for forming slots and nothing without bits', () => {
    const { spec } = systemWith(2)
    const fb = new Framebuffer(200, 200)
    drawFormingRings(fb, 100, 100, 60 / ART_SCALE, spec.planets, 0, 1)
    expect(fb.pixels.every((p) => p === 0)).toBe(true)
    drawFormingRings(fb, 100, 100, 60 / ART_SCALE, spec.planets, 1 << spec.planets[0].index, 1)
    expect(fb.pixels.some((p) => p !== 0)).toBe(true)
  })

})
