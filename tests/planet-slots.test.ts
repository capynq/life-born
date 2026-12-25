import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FeedFocus, type FeedFocusDeps } from '../src/app/feedFocus'
import { selectTourTarget } from '../src/app/galaxyTourWiring'
import { lostAt } from '../src/app/planetResume'
import { savedRowsOf, type SavedRowsDeps } from '../src/app/savedRows'
import { SavedBook } from '../src/app/savedBodies'
import { SelectionPhase, type SelectionPhaseDeps } from '../src/app/phases/selectionPhase'
import { SelectionControl, type SelectionControlDeps } from '../src/app/selectionControl'
import { WorldLookup, type WorldLookupDeps } from '../src/app/worldLookup'
import { LiveMeasure, emptyLive } from '../src/galaxies/measure'
import { Flag, Kind } from '../src/sim/bodies'
import { countPlanetsAndMoons, presentPlanets, readSlot, systemOfStar, type SystemSpec } from '../src/systems'
import { FORMING_BITS } from '../src/systems/formation'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { createFeedWorld } from '../src/app/feedWorld'
import { resolveSubject } from '../src/ui/feedResolve'
import { Selection } from '../src/ui/selection'
import { STRIP_MAX_SLOTS } from '../src/ui/planetStrip'
import { artMark, type RowArt } from '../src/ui/savedList'
import type { PlanetClass } from '../src/systems/types'
import { allocateFrame } from '../src/worker/frameData'
import type { FrameData } from '../src/worker/protocol'

const SEED = 4

function systemWith(min: number): { id: number; spec: SystemSpec } {
  for (let id = 1; id < 5000; id++) {
    const spec = systemOfStar(SEED, id)
    if (spec.planets.length >= min && spec.planets.some((p) => p.moons.length > 0)) {
      return { id, spec }
    }
  }
  throw new Error('no system')
}

function frameWithStar(id: number, mask = 0, cut = 0, forming = 0): FrameData {
  const frame = allocateFrame(8)
  frame.count = 1
  frame.id[0] = id
  frame.kind[0] = Kind.Star
  frame.mass[0] = GAME_MASS_PER_SUN
  frame.sysId[0] = id
  frame.sysMask[0] = mask
  frame.sysCut[0] = cut
  frame.sysForming[0] = forming
  frame.age[0] = 5
  frame.radius[0] = 0.0001
  return frame
}

function addRogue(frame: FrameData, id: number, sysId: number, planetIndex: number): void {
  const at = frame.count++
  frame.id[at] = id
  frame.kind[at] = Kind.Planet
  frame.flags[at] = Flag.Rogue
  frame.sysId[at] = sysId
  frame.rogueIdx[at] = planetIndex
}

const { id, spec } = systemWith(4)
const [p0, p1, p2] = spec.planets

function between(inner: number, outer: number): number {
  return (inner + outer) / 2
}

describe('readSlot is the one answer', () => {
  test('present, forming, never, stripped, engulfed, rogue and absent', () => {
    expect(readSlot(frameWithStar(id), 0, spec, p0.index).state).toBe('present')
    expect(readSlot(frameWithStar(id, 0, 0, 1 << p0.index), 0, spec, p0.index).state).toBe('forming')
    expect(readSlot(frameWithStar(id, 1 << p0.index, 0, (1 << p0.index) << 8), 0, spec, p0.index).state).toBe('never')
    expect(readSlot(frameWithStar(id, 1 << p0.index), 0, spec, p0.index).state).toBe('stripped')
    expect(readSlot(frameWithStar(id, 0, between(p0.x, p1.x)), 0, spec, p0.index).state).toBe('engulfed')
    const rogue = frameWithStar(id, 1 << p0.index)
    addRogue(rogue, 99, id, p0.index)
    expect(readSlot(rogue, 0, spec, p0.index).state).toBe('rogue')
    expect(readSlot(frameWithStar(id), 0, spec, 99).state).toBe('absent')
    expect(readSlot(frameWithStar(id), -1, spec, p0.index).state).toBe('absent')
  })

  test('a planet and its siblings read on their own bits', () => {
    const frame = frameWithStar(id, 1 << p1.index)
    expect(readSlot(frame, 0, spec, p0.index).state).toBe('present')
    expect(readSlot(frame, 0, spec, p1.index).state).toBe('stripped')
    expect(readSlot(frame, 0, spec, p2.index).state).toBe('present')
  })
})

describe('slot capacity', () => {
  test('no system has more planets than the forming word and the strip have bits and slots for', () => {
    let most = 0
    for (let sys = 1; sys <= 3000; sys++) {
      const planets = systemOfStar(SEED, sys).planets
      most = Math.max(most, planets.length)
      expect(planets.every((p) => p.index < FORMING_BITS)).toBe(true)
    }
    expect(most).toBeLessThanOrEqual(FORMING_BITS)
    expect(most).toBeLessThanOrEqual(STRIP_MAX_SLOTS)
  })
})

function createFeedWorldForTest(frame: FrameData, lookup: WorldLookup): ReturnType<typeof createFeedWorld> {
  return createFeedWorld({
    seed: SEED,
    client: { latest: frame },
    camera: { x: 0, y: 0 },
    habitability: { get: () => undefined },
    galaxies: { find: () => undefined, list: [], haloName: () => undefined, galaxyNameOfBody: () => undefined, born: new Map() },
    names: { baseOfBody: () => undefined },
    lookup,
  } as unknown as Parameters<typeof createFeedWorld>[0])
}

function lookupFor(frame: FrameData): WorldLookup {
  return new WorldLookup({ seed: SEED, client: { latest: frame }, naming: { hostSpecOf: (sys: number) => systemOfStar(SEED, sys) }, rogueCauses: { get: () => undefined } } as unknown as WorldLookupDeps)
}

describe('feed, calendar and Story open a lost planet where it was', () => {
  const subject = { kind: 'planet' as const, id, sysId: id, planetIndex: p0.index }

  test('a present planet resolves as present and a lost one as gone, at its star', () => {
    const present = frameWithStar(id)
    const lost = frameWithStar(id, 1 << p0.index)
    const engulfed = frameWithStar(id, 0, between(p0.x, p1.x))
    expect(resolveSubject(subject, createFeedWorldForTest(present, lookupFor(present))).present).toBe(true)
    for (const frame of [lost, engulfed]) {
      const result = resolveSubject(subject, createFeedWorldForTest(frame, lookupFor(frame)))
      expect(result.present).toBe(false)
      expect(result.starId).toBe(id)
      expect(result.x).toBeDefined()
    }
  })

  test('a subject of the system or the star stays present while the star is there', () => {
    const lost = frameWithStar(id, 1 << p0.index)
    const world = createFeedWorldForTest(lost, lookupFor(lost))
    expect(resolveSubject({ kind: 'system', id, sysId: id }, world).present).toBe(true)
    expect(resolveSubject({ kind: 'star', id }, world).present).toBe(true)
  })
})

describe('opening a lost planet from the Story, the calendar or the Saved list', () => {
  function focusFor(frame: FrameData): { focus: FeedFocus; selected: string[]; glides: { x: number; y: number; time: number | undefined }[] } {
    const lookup = lookupFor(frame)
    const selected: string[] = []
    const glides: { x: number; y: number; time: number | undefined }[] = []
    frame.time = 777
    const deps = {
      feedWorld: createFeedWorldForTest(frame, lookup),
      names: { record: () => undefined },
      selector: { selectPlanet: () => selected.push('planet'), selectStar: () => selected.push('star'), selectGalaxy: () => selected.push('galaxy'), model: {} },
      lookup,
      cam: { dive: () => selected.push('dive'), glideToPlace: (x: number, y: number, _reason: string, time?: number) => glides.push({ x, y, time }), back: { rememberOnce() {} }, flyToSelection() {} },
    } as unknown as FeedFocusDeps
    return { focus: new FeedFocus(deps), selected, glides }
  }

  test('a lost planet glides to where its star is now, dated now, and selects nothing', () => {
    for (const frame of [frameWithStar(id, 1 << p0.index), frameWithStar(id, 0, between(p0.x, p1.x))]) {
      frame.x[0] = 12
      frame.y[0] = -3
      const { focus, selected, glides } = focusFor(frame)
      focus.focusEntry({ subject: { kind: 'planet', id, planetIndex: p0.index }, time: 0 })
      expect(selected).toEqual([])
      expect(glides).toEqual([{ x: 12, y: -3, time: 777 }])
    }
  })

  test('a present planet is selected and dived to', () => {
    const { focus, selected, glides } = focusFor(frameWithStar(id, 1 << p0.index))
    focus.focusEntry({ subject: { kind: 'planet', id, planetIndex: p1.index }, time: 0 })
    expect(selected).toEqual(['planet', 'dive'])
    expect(glides).toEqual([])
  })

  test('a saved planet that went rogue reads rogue, and the resume check calls it lost', () => {
    const frame = frameWithStar(id, 1 << p0.index)
    addRogue(frame, 99, id, p0.index)
    const lookup = lookupFor(frame)
    expect(lookup.slotAt(frame, 0, p0.index).state).toBe('rogue')
    expect(lostAt(lookup, id, p0.index, frame)).toBe(true)
    expect(lostAt(lookup, id, p1.index, frame)).toBe(false)
    expect(lostAt(lookup, id + 1, p1.index, frame)).toBe(true)
  })
})

describe('a mouse take-over of the idle tour', () => {
  function takeOver(frame: FrameData, planetIndex: number): string[] {
    const calls: string[] = []
    const selector = { selectGalaxy: () => calls.push('galaxy'), selectStar: () => calls.push('star'), selectPlanet: () => calls.push('planet') }
    selectTourTarget({ kind: 'world', key: 'w', caption: '', starId: id, planetIndex, name: 'x' } as never, selector as never, frame, lookupFor(frame))
    return calls
  }

  test('selects the planet while it is there and its star once it is lost', () => {
    expect(takeOver(frameWithStar(id), p0.index)).toEqual(['planet'])
    expect(takeOver(frameWithStar(id, 1 << p0.index), p0.index)).toEqual(['star'])
    expect(takeOver(frameWithStar(id, 0, between(p0.x, p1.x)), p0.index)).toEqual(['star'])
  })
})

describe('the Saved list reads a lost planet as lost', () => {
  function depsFor(frame: FrameData | null, book: SavedBook): SavedRowsDeps {
    const lookup = lookupFor(frame ?? frameWithStar(id))
    return {
      seed: SEED,
      book,
      adopted: () => [],
      latest: () => frame,
      lookup: { slotAt: lookup.slotAt, hostSpecOf: lookup.hostSpecOf, worldStateOf: () => ({ cls: 'temperate', tempK: 280, aAU: 1 }) as never, hostLookOf: () => ({ metals: 1, age: 1000, tone: 0.55 }) },
      bodyTitle: () => '',
      focus: () => {},
      jumpToStar: () => {},
      showPlaceOf: () => {},
      selectStar: () => {},
      release: () => {},
      releaseKey: () => {},
    }
  }

  function bookWith(...refs: Parameters<SavedBook['toggle']>[0][]): SavedBook {
    const book = new SavedBook(() => [])
    refs.forEach((ref) => book.toggle(ref))
    return book
  }

  test('a stripped planet and its moon are gone rows, a rogue one reads rogue, a present one reads normally', () => {
    const moonHost = spec.planets.find((p) => p.moons.length > 0) ?? p0
    const frame = frameWithStar(id, (1 << p0.index) | (1 << moonHost.index), 0)
    if (moonHost.index === p0.index) {
      addRogue(frame, 99, id, p0.index)
    }
    const book = bookWith({ kind: 'planet', id, planet: p0.index }, { kind: 'moon', id, planet: moonHost.index, moon: 0 }, { kind: 'planet', id, planet: p2.index })
    const rows = savedRowsOf(depsFor(frame, book))
    const planetRow = rows.find((r) => r.key === `p${id}.${p0.index}`)
    expect(planetRow?.gone).toBe(true)
    expect(planetRow?.state).toBe(moonHost.index === p0.index ? 'rogue planet' : 'lost')
    const moonRow = rows.find((r) => r.key === `m${id}.${moonHost.index}.0`)
    expect(moonRow?.gone).toBe(true)
    expect(moonRow?.unsave).toBeDefined()
    const live = rows.find((r) => r.key === `p${id}.${p2.index}`)
    if (p2.index !== moonHost.index) {
      expect(live?.gone).toBeUndefined()
      expect(live?.state).toBe('temperate world')
    }
  })

  test('a saved temperate world that turned rogue reads rogue planet, not its old class', () => {
    const frame = frameWithStar(id, 1 << p0.index)
    addRogue(frame, 99, id, p0.index)
    const rows = savedRowsOf(depsFor(frame, bookWith({ kind: 'planet', id, planet: p0.index })))
    expect(rows).toHaveLength(1)
    expect(rows[0].state).toBe('rogue planet')
    expect(rows[0].gone).toBe(true)
  })

  test('a saved world with life says so after its class, and a lifeless one does not', () => {
    const frame = frameWithStar(id)
    const base = depsFor(frame, bookWith({ kind: 'planet', id, planet: p0.index }))
    const lively = savedRowsOf({ ...base, lookup: { ...base.lookup, lifeWordOf: () => 'Minds have risen' } })
    expect(lively[0].state).toBe('temperate world · minds have risen')
    const bare = savedRowsOf({ ...base, lookup: { ...base.lookup, lifeWordOf: () => '' } })
    expect(bare[0].state).toBe('temperate world')
  })

  test('an engulfed planet reads as swallowed', () => {
    const frame = frameWithStar(id, 0, between(p0.x, p1.x))
    const rows = savedRowsOf(depsFor(frame, bookWith({ kind: 'planet', id, planet: p0.index })))
    expect(rows[0].state).toBe('swallowed by its star')
  })

  test('a planet of a star that became a white dwarf is read from the white dwarf', () => {
    const frame = frameWithStar(id)
    frame.id[0] = id + 500
    frame.kind[0] = Kind.WhiteDwarf
    const rows = savedRowsOf(depsFor(frame, bookWith({ kind: 'planet', id, planet: p0.index })))
    expect(rows[0].state).toBe('temperate world · around a white dwarf')
    expect(rows[0].gone).toBeUndefined()
  })

  test('a world under a red giant says so, and its thumbnail is drawn anew when its star swells', () => {
    const calm = frameWithStar(id)
    const swollen = frameWithStar(id)
    swollen.flags[0] = Flag.Giant
    const book = bookWith({ kind: 'planet', id, planet: p0.index })
    const before = savedRowsOf(depsFor(calm, book))[0]
    const after = savedRowsOf(depsFor(swollen, book))[0]
    expect(before.state).toBe('temperate world')
    expect(after.state).toBe('temperate world · around a red giant')
    expect(after.state).not.toBe(before.state)
  })

  test('a thumbnail is marked by its class and a coarse heat, so a world that scorches is repainted', () => {
    const planet = {} as never
    const art = (cls: PlanetClass, tempK: number): RowArt => ({ kind: 'planet', planet, cls, starSeed: 1, planetIndex: 0, tempK })
    expect(artMark(art('desert', 300))).toBe(artMark(art('desert', 305)))
    expect(artMark(art('desert', 300))).not.toBe(artMark(art('desert', 700)))
    expect(artMark(art('desert', 300))).not.toBe(artMark(art('lava', 300)))
    expect(artMark({ kind: 'star', look: { kind: 'star', radius: 9 } })).toBe('')
  })

  test('a planet whose star is gone keeps a row that can be unsaved', () => {
    const frame = frameWithStar(id + 1)
    const rows = savedRowsOf(depsFor(frame, bookWith({ kind: 'planet', id, planet: p0.index })))
    expect(rows).toHaveLength(1)
    expect(rows[0].gone).toBe(true)
    expect(rows[0].unsave).toBeDefined()
  })
})

describe('the strip reads a rogue from the body that is there', () => {
  function stripOf(frame: FrameData): readonly string[] {
    const lookup = new WorldLookup({ seed: SEED, client: { latest: frame }, naming: { hostSpecOf: (sys: number) => systemOfStar(SEED, sys) }, rogueCauses: { get: () => ({ cause: 'ejected', rogue: true }) } } as unknown as WorldLookupDeps)
    return lookup.siblingStrip(frame, 0, spec, id, hostMaskOf(frame), 0).statuses ?? []
  }

  function hostMaskOf(frame: FrameData): number {
    return frame.sysMask[0]
  }

  test('a drifting rogue keeps the rogue mark, and once it is absorbed the slot reads lost', () => {
    const drifting = frameWithStar(id, 1 << p0.index)
    addRogue(drifting, 99, id, p0.index)
    expect(stripOf(drifting)[0]).toBe('stripped')
    expect(stripOf(frameWithStar(id, 1 << p0.index))[0]).toBe('lost')
  })

  test('the star line counts the planets that are there, as the HUD does', () => {
    const mask = (1 << p0.index) | (1 << p1.index)
    expect(presentPlanets(spec.planets, mask, 0, 0)).toHaveLength(spec.planets.length - 2)
    expect(presentPlanets(spec.planets, 0, between(p0.x, p1.x), 0)).toHaveLength(spec.planets.length - 1)
    expect(presentPlanets(spec.planets, 0, 0, 1 << p2.index)).toHaveLength(spec.planets.length - 1)
  })
})

describe('galaxy and HUD planet totals agree', () => {
  test('a galaxy counts the present planets of its stars and white dwarfs, as the HUD does', () => {
    const frame = frameWithStar(id, (1 << p0.index) | (1 << p1.index), 0, 0)
    const other = systemWith(5)
    frame.count = 2
    frame.id[1] = other.id + 100
    frame.kind[1] = Kind.WhiteDwarf
    frame.sysId[1] = other.id
    frame.sysCut[1] = between(other.spec.planets[0].x, other.spec.planets[1].x)
    frame.mass[1] = 1
    const members = new Set<number>([frame.id[0], frame.id[1]])
    const live = new LiveMeasure(SEED).measure(frame as never, members, emptyLive())
    expect(live?.planets).toBe(countPlanetsAndMoons(frame, SEED).planets)
    expect(live?.planets).toBe(spec.planets.length - 2 + other.spec.planets.length - 1)
    expect(live?.planets).toBeGreaterThan(spec.planets.length - 2)
  })
})

describe('a selection cannot hold a slot that is not there', () => {
  function selectorFor(frame: FrameData): SelectionControl {
    const deps = {
      model: new Selection(),
      galaxyWatch: { drop() {}, sel: null },
      milestones: { markDone() {} },
      lookup: { systemAround: () => spec },
      names: { endingOf: () => undefined },
      client: { latest: frame },
      now: () => 0,
    } as unknown as SelectionControlDeps
    return new SelectionControl(deps)
  }

  test('stripped, engulfed and never-formed slots refuse; a present slot selects', () => {
    for (const frame of [frameWithStar(id, 1 << p0.index), frameWithStar(id, 0, between(p0.x, p1.x)), frameWithStar(id, 0, 0, (1 << p0.index) << 8)]) {
      const selector = selectorFor(frame)
      selector.selectPlanet(id, p0.index, p0.name)
      expect(selector.planet).toBeNull()
      selector.selectMoon(id, p0.index, 0)
      expect(selector.planet).toBeNull()
    }
    const selector = selectorFor(frameWithStar(id, 1 << p0.index))
    selector.selectPlanet(id, p1.index, p1.name)
    expect(selector.planet?.index).toBe(p1.index)
  })

  test('the lookup refuses to place a lost planet, so a flight to it ends', () => {
    const frame = frameWithStar(id, 0, between(p0.x, p1.x))
    const lookup = lookupFor(frame)
    const out = { x: 0, y: 0 }
    expect(lookup.focusWorld({ starId: id, planetIndex: p0.index, moonIndex: null }, frame, 0, out)).toBe(false)
    expect(lookup.focusWorld({ starId: id, planetIndex: p1.index, moonIndex: null }, frame, 0, out)).toBe(true)
  })
})

describe('the selected planet is dropped when its slot goes', () => {
  function phaseFor(frame: FrameData, state: { cleared: string[]; toasts: string[][]; logged: string[][]; passed?: unknown[][] }): { phase: SelectionPhase; selector: SelectionControl; selection: Selection } {
    const selection = new Selection()
    const lookup = lookupFor(frame)
    const selector = new SelectionControl({
      model: selection,
      galaxyWatch: { drop() {}, sel: null },
      milestones: { markDone() {} },
      lookup,
      names: { endingOf: () => undefined },
      client: { latest: frame },
      now: () => 0,
    } as unknown as SelectionControlDeps)
    const original = selector.clear.bind(selector)
    selector.clear = (reason: string) => {
      state.cleared.push(reason)
      original(reason)
    }
    const deps = {
      selection,
      toasts: { push: (lines: string[]) => state.toasts.push(lines), log: (lines: string[]) => state.logged.push(lines) },
      names: { successorOf: () => null },
      rogueCauses: { get: () => undefined },
      selector,
      lookup,
      impacts: { step() {} },
      cam: { passFocus: (...of: unknown[]) => state.passed?.push(['focus', ...of]) },
      closeUp: { passGoal: (...of: unknown[]) => state.passed?.push(['goal', ...of]), easeToCap: (over: boolean) => state.passed?.push(['ease', over]) },
    } as unknown as SelectionPhaseDeps
    return { phase: new SelectionPhase(deps), selector, selection }
  }

  function tick(phase: SelectionPhase, frame: FrameData, at: number): number {
    const c = { at, index: -1 } as unknown as Parameters<SelectionPhase['resolve']>[0]
    phase.resolve(c, frame)
    return c.index
  }

  test('an engulfed planet is cleared at once, logged and not toasted (LB-20)', () => {
    const frame = frameWithStar(id)
    const state = { cleared: [] as string[], toasts: [] as string[][], logged: [] as string[][] }
    const { phase, selector } = phaseFor(frame, state)
    selector.selectPlanet(id, p0.index, p0.name)
    expect(tick(phase, frame, 0)).toBe(0)
    frame.sysCut[0] = between(p0.x, p1.x)
    tick(phase, frame, 16)
    expect(selector.planet).toBeNull()
    expect(state.cleared).toEqual(['planet-lost-mask'])
    expect(state.toasts).toHaveLength(0)
    expect(state.logged).toHaveLength(1)
    expect(JSON.stringify(state.logged[0])).toContain('swallowed')
  })

  test.each([[null, 0, false], [0, null, true]] as const)('a planet torn away stays chosen and followed as the lone world it is, from its moon %p too', (moon, sun, over) => {
    const world = spec.planets.find((p) => p.moons.length > 0) ?? p0
    if (moon !== null && world.moons.length === 0) {
      return
    }
    const frame = frameWithStar(id)
    const state = { cleared: [] as string[], toasts: [] as string[][], logged: [] as string[][], passed: [] as unknown[][] }
    const { phase, selector, selection } = phaseFor(frame, state)
    if (moon === null) {
      selector.selectPlanet(id, world.index, world.name)
    } else {
      selector.selectMoon(id, world.index, moon)
    }
    selection.toggleFollow(true)
    frame.sysMask[0] = 1 << world.index
    addRogue(frame, id + 500, id, world.index)
    expect(tick(phase, frame, 0)).toBe(1)
    expect(selection.id).toBe(id + 500)
    expect(selector.planet).toBeNull()
    expect(selection.following).toBe(true)
    expect(state.passed).toEqual([['focus', id, sun, id + 500, world.index], ['goal', id, id + 500, world.index], ['ease', over]])
    expect(state.toasts).toHaveLength(0)
  })

  test('a planet thrown out as its star ends stays chosen and followed as the lone world it is, under the id its system had', () => {
    const [body, rogue] = [id + 300, id + 500]
    const frame = frameWithStar(id)
    frame.id[0] = body
    const state = { cleared: [] as string[], toasts: [] as string[][], logged: [] as string[][], passed: [] as unknown[][] }
    const { phase, selector, selection } = phaseFor(frame, state)
    selector.selectPlanet(body, p1.index, p1.name)
    selection.toggleFollow(true)
    expect(tick(phase, frame, 0)).toBe(0)
    frame.id[0] = id + 301
    frame.kind[0] = Kind.NeutronStar
    frame.sysId[0] = -1
    addRogue(frame, rogue - 1, id, p0.index)
    addRogue(frame, rogue, id, p1.index)
    expect(tick(phase, frame, 16)).toBe(2)
    expect(selection.id).toBe(rogue)
    expect(selector.planet).toBeNull()
    expect(selection.following).toBe(true)
    expect(state.passed).toEqual([['focus', body, 0, rogue, p1.index], ['goal', body, rogue, p1.index], ['ease', false]])
    expect(state.cleared).toEqual([])
    expect(state.logged).toHaveLength(1)
  })

  test('a planet whose host star has gone is cleared after the grace', () => {
    const frame = frameWithStar(id)
    const state = { cleared: [] as string[], toasts: [] as string[][], logged: [] as string[][] }
    const { phase, selector } = phaseFor(frame, state)
    selector.selectPlanet(id, p0.index, p0.name)
    frame.count = 0
    expect(tick(phase, frame, 100)).toBe(-1)
    expect(selector.planet).not.toBeNull()
    tick(phase, frame, 5000)
    expect(selector.planet).toBeNull()
    expect(state.cleared).toEqual(['planet-missing-500ms'])
  })
})

describe('no reader reaches a planet by a raw index without asking the slot', () => {
  const ALLOWED: Record<string, number> = {
    'app/cardHandlers.ts': 0,
    'app/closeTargets.ts': 1,
    'app/closeUp.ts': 1,
    'app/closeSelf.ts': 1,
    'app/crumbPort.ts': 1,
    'app/feedFocus.ts': 1,
    'app/feedWorld.ts': 1,
    'app/input.ts': 1,
    'app/markers.ts': 1,
    'app/nextWorld.ts': 3,
    'app/phases/cardPhase.ts': 1,
    'app/planetResume.ts': 2,
    'app/savedRows.ts': 1,
    'app/selectionControl.ts': 3,
    'app/selfFocus.ts': 1,
    'app/worldLookup.ts': 1,
    'ui/planetStrip.ts': 5,
  }

  function filesIn(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesIn(join(dir, entry.name)) : entry.name.endsWith('.ts') ? [join(dir, entry.name)] : []))
  }

  test('the count of `.planets[` reads in app/ and ui/ only goes down', () => {
    const counts: Record<string, number> = {}
    for (const area of ['app', 'ui']) {
      for (const file of filesIn(join(import.meta.dir, '..', 'src', area))) {
        const hits = (readFileSync(file, 'utf8').match(/\.planets\[/g) ?? []).length
        if (hits > 0) {
          counts[`${area}/${file.split(`/src/${area}/`)[1]}`] = hits
        }
      }
    }
    for (const [file, hits] of Object.entries(counts)) {
      expect(hits).toBeLessThanOrEqual(ALLOWED[file] ?? 0)
    }
  })
})
