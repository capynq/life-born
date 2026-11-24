import { describe, expect, test } from 'bun:test'
import { createCardHandlers, type CardWorld } from '../src/app/cardHandlers'
import { WorldLookup, type WorldLookupDeps } from '../src/app/worldLookup'
import { Kind } from '../src/sim/bodies'
import { systemOfStar, type SystemSpec } from '../src/systems'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { planetIndexOfSlot } from '../src/ui/planetStrip'
import { allocateFrame } from '../src/worker/frameData'
import type { FrameData } from '../src/worker/protocol'

const SEED = 4

function systemWith(min: number): { id: number; spec: SystemSpec } {
  for (let id = 1; id < 5000; id++) {
    const spec = systemOfStar(SEED, id)
    if (spec.planets.length >= min) {
      return { id, spec }
    }
  }
  throw new Error('no system')
}

function frameWithStar(id: number, forming: number): FrameData {
  const frame = allocateFrame(4)
  frame.count = 1
  frame.id[0] = id
  frame.kind[0] = Kind.Star
  frame.mass[0] = GAME_MASS_PER_SUN
  frame.sysId[0] = id
  frame.sysForming[0] = forming
  frame.age[0] = 0.5
  frame.radius[0] = 0.0001
  return frame
}

describe('a strip click selects the planet it shows', () => {
  const { id, spec } = systemWith(4)
  const neverFirst = (1 << 0) << 8
  const frame = frameWithStar(id, neverFirst)
  const lookup = new WorldLookup({ seed: SEED, client: { latest: frame }, naming: { hostSpecOf: (sys: number) => systemOfStar(SEED, sys) }, rogueCauses: { get: () => undefined } } as unknown as WorldLookupDeps)
  const strip = lookup.siblingStrip(frame, 0, spec, id, 0, 0)

  test('the strip leaves the never slot out, so its slots are shifted from the system list', () => {
    expect(strip.planets).toHaveLength(spec.planets.length - 1)
    expect(strip.planets[0]).toBe(spec.planets[1])
  })

  test('every slot selects the planet of that slot through the card handler', () => {
    const picked: string[] = []
    const world = {
      client: { latest: frame },
      lookup,
      selection: { id },
      seed: SEED,
      camera: { zoom: 1, framesSystem: () => true },
      closeUp: { travelTo: () => false, moveTo: () => 'hold' },
      cam: { glideToPlanet: () => undefined },
      selector: { selectPlanet: (_star: number, _index: number, name: string) => picked.push(name) },
    } as unknown as CardWorld
    const handlers = createCardHandlers(() => world)
    strip.planets.forEach((planet, slot) => {
      handlers.onSelectPlanet(planetIndexOfSlot(strip.planets, slot))
      expect(picked[slot]).toBe(planet.name)
    })
    expect(picked).toHaveLength(strip.planets.length)
  })
})

describe('the strip marks the planets that are saved', () => {
  const { id, spec } = systemWith(4)
  const neverFirst = (1 << 0) << 8
  const frame = frameWithStar(id, neverFirst)
  const lookup = new WorldLookup({ seed: SEED, client: { latest: frame }, naming: { hostSpecOf: (sys: number) => systemOfStar(SEED, sys) }, rogueCauses: { get: () => undefined } } as unknown as WorldLookupDeps)

  test('a slot is marked by the planet it shows, whatever its place in the strip', () => {
    const saved = spec.planets[2].index
    const strip = lookup.siblingStrip(frame, 0, spec, id, 0, 0, undefined, (sys, planet) => sys === id && planet === saved)
    expect(strip.saved).toHaveLength(strip.planets.length)
    expect(strip.planets.map((p, slot) => (strip.saved?.[slot] === true ? p.index : -1)).filter((i) => i >= 0)).toEqual([saved])
  })

  test('a strip asked nothing about saves carries no marks', () => {
    expect(lookup.siblingStrip(frame, 0, spec, id, 0, 0).saved).toBeUndefined()
  })
})
