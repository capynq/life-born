import { describe, expect, test } from 'bun:test'
import { CivLayer } from '../src/app/civLayer'
import type { StationScene } from '../src/app/stationScene'
import { WorldLookup, type WorldLookupDeps } from '../src/app/worldLookup'
import type { ColonyLook } from '../src/render/colonies/colonyRule'
import type { StationSeat } from '../src/render/stations/stationHomes'
import { STATE } from '../src/render/stations/stations.constants'
import { Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems'
import { isCloudClass } from '../src/surface/morphPlan'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { InfoCard } from '../src/ui/infoCard'
import type { SlotWorks } from '../src/ui/stripWorksRule'
import { allocateFrame } from '../src/worker/frameData'

/* Which world of the card's row is told to have a station or a colony (LB-143). */

const SEED = 4
const look = { grown: 4.9, state: STATE.live, ferries: 1 } as const
const colony = { ruined: false, lit: 1 } as unknown as ColonyLook

const { id, spec } = (() => {
  for (let sys = 1; ; sys++) {
    const found = systemOfStar(SEED, sys)
    if (found.planets.length >= 4 && found.planets.length <= 8) {
      return { id: sys, spec: found }
    }
  }
})()

/* Every world has both a station and a colony. */
function worksWith(mask: number, forming: number): { works: (SlotWorks | null)[]; cloud: boolean[] } {
  const frame = allocateFrame(4)
  frame.count = 1
  frame.id[0] = id
  frame.kind[0] = Kind.Star
  frame.mass[0] = GAME_MASS_PER_SUN
  frame.sysId[0] = id
  frame.sysForming[0] = forming
  frame.age[0] = 0.5
  frame.radius[0] = 0.0001
  const civ = { markOf: () => undefined, colonyAt: () => colony, stationAt: () => ({ civ: 4, look }) }
  const lookup = new WorldLookup({ seed: SEED, client: { latest: frame }, naming: { hostSpecOf: (sys: number) => systemOfStar(SEED, sys) }, rogueCauses: { get: () => undefined }, civ } as unknown as WorldLookupDeps)
  const strip = lookup.siblingStrip(frame, 0, spec, id, mask, 0)
  return { works: [...strip.works!], cloud: strip.states.map((s) => isCloudClass(s.cls)) }
}

describe('the works of the row', () => {
  test('a colony under a deck of cloud is not marked, its station is', () => {
    const { works, cloud } = worksWith(0, 0)
    expect(new Set(cloud).size).toBe(2)
    works.forEach((w, k) => {
      expect(w!.station).not.toBeNull()
      expect(w!.colony === null).toBe(cloud[k])
    })
  })

  test('a lost world and one still forming have none, the others keep theirs', () => {
    const bit = 1 << spec.planets[1].index
    for (const { works } of [worksWith(bit, 0), worksWith(0, bit)]) {
      expect(works).toHaveLength(spec.planets.length)
      expect(works.map((w) => w === null)).toEqual(spec.planets.map((_, k) => k === 1))
    }
  })

  test('the card hands its row the works, and takes them away with the system', () => {
    const seen: unknown[] = []
    const card = Object.assign(Object.create(InfoCard.prototype) as object, {
      strip: { setSystem: () => {}, hide: () => {} },
      dom: { row: { show: () => {}, works: { show: (system: unknown) => seen.push(system) } } },
    }) as unknown as InfoCard
    const system = { planets: [] } as never
    card.setSystem(system, null)
    card.setSystem(undefined, null)
    expect(seen).toEqual([system, undefined])
  })
})

test('a station is found by its own world, not by its system alone', () => {
  const layer = new CivLayer()
  const seat = (civ: number, slot: number): StationSeat => ({ civ, hue: 1, slot, ring: 0, settled: false, looks: [{ ...look, ferries: civ }] })
  const scene = (layer as unknown as { stationScene: StationScene }).stationScene
  let synced = 0
  Object.defineProperty(scene, 'homes', { value: new Map([[7, [seat(4, 1), seat(6, 3)]]]) })
  Object.assign(scene, { sync: () => synced++ })
  expect(layer.stationAt(7, 1)).toEqual({ civ: 4, look: { ...look, ferries: 4 } })
  expect(layer.stationAt(7, 3)).toEqual({ civ: 6, look: { ...look, ferries: 6 } })
  expect(layer.stationAt(7, 2)).toBeNull()
  expect(layer.stationAt(8, 1)).toBeNull()
  expect(synced).toBe(4)
})
