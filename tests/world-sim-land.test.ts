import { describe, expect, test } from 'bun:test'
import { landKeyOf } from '../src/features/worlds/script'
import { CLIMATE_BUCKET_K } from '../src/surface/inputs'
import { planetSeed } from '../src/surface/seed'
import { effectiveSpec } from '../src/systems/bombardment'
import { planetStateFor } from '../src/systems/classify'
import { ageHost, habitabilityLight, hostTimeOf } from '../src/systems/habitability'
import { hostClimate } from '../src/systems/handRows'
import { hostTraits } from '../src/systems/lost'
import { pairAt } from '../src/systems/pairDisplay'
import { starSystemSeed, systemOfStar } from '../src/systems/seed'
import { civStateOf } from '../src/features/civs/state'
import { worldOf } from './helpers/civSim'
import { homeSetUp, plainTo, recordsOf } from './helpers/worldSim'

const TIMEOUT = 120_000

describe('the globe inputs, sim and page', () => {
  test("the sim's land key equals what the page reads off a frame for the same world", () => {
    const { host } = homeSetUp()
    plainTo(host, host.region.steps + 40)
    const w = worldOf(host)
    const frame = host.snapshot().frame
    const seed = host.region.seed
    const records = recordsOf(host)
    expect(records.length).toBeGreaterThan(0)
    for (const record of records) {
      const civ = w.civs[record.civ]
      const key = landKeyOf(host.region, w, civ)
      const hostId = civStateOf(host.region).host[civ.home]
      let at = -1
      for (let i = 0; i < frame.count; i++) {
        at = frame.id[i] === hostId ? i : at
      }
      expect(at).toBeGreaterThanOrEqual(0)
      const aged = ageHost(frame.mass[at], pairAt(seed, frame, at, hostId), hostTimeOf(frame, at))
      const light = habitabilityLight(aged.mass, aged.pair)
      const spec = effectiveSpec(systemOfStar(seed, key.sysId), hostTraits(frame, at), hostClimate(frame, at))
      const planet = spec.planets.find((p) => p.index === key.slot)!
      const state = planetStateFor(planet, light)
      const page = {
        seed: planetSeed(starSystemSeed(seed, key.sysId), planet.index),
        cls: state.cls,
        wet: planet.wet ? 1 : 0,
        bare: planet.bare === true ? 1 : 0,
        tempK: Math.round(state.tempK / CLIMATE_BUCKET_K) * CLIMATE_BUCKET_K,
      }
      expect({ seed: key.seed, cls: key.cls, wet: key.wet, bare: key.bare, tempK: key.tempK }).toEqual(page)
    }
  }, TIMEOUT)
})
