import { beforeAll, describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { isOlderUniverse } from '../src/save/migrate'
import type { SaveRecord } from '../src/save/format'
import { countMoons, countPlanets, countPlanetsAndMoons, type StarSource } from '../src/systems/host'
import { hostCut, hostForming, hostMask, hostSystemId, hostsSystem, slotStatus } from '../src/systems/lost'
import { systemOfStar } from '../src/systems/seed'
import { openSimHost } from '../src/worker/simHost'

const FIXTURE = new URL('./fixtures/save-f4c5694.v8.gz', import.meta.url).pathname
const MIN_HOSTS = 300
const CHUNK_STEPS = 300
const MAX_STEPS = 27_000

interface Plain {
  planets: number
  moons: number
}

function plainCounts(source: StarSource, worldSeed: number): Plain {
  const plain: Plain = { planets: 0, moons: 0 }
  for (let i = 0; i < source.count; i++) {
    const raw = source.sysId === undefined ? -1 : source.sysId[i]
    if (!hostsSystem(source.kind[i], raw)) {
      continue
    }
    const spec = systemOfStar(worldSeed, hostSystemId(source, i))
    for (const planet of spec.planets) {
      if (slotStatus(planet, hostMask(source, i), hostCut(source, i), hostForming(source, i)) === null) {
        plain.planets++
        plain.moons += planet.moons.length
      }
    }
  }
  return plain
}

let source: StarSource
let worldSeed = 0
let hosts = 0

beforeAll(() => {
  const record = deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord
  worldSeed = record.seed
  const opened = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
  if (!opened.ok) {
    throw new Error(opened.reason)
  }
  const { host } = opened
  const planetHosts = (): number => {
    const { frame } = host.snapshot()
    let count = 0
    for (let i = 0; i < frame.count; i++) {
      if (hostsSystem(frame.kind[i], frame.sysId[i])) {
        count++
      }
    }
    return count
  }
  while (host.region.steps < MAX_STEPS) {
    hosts = planetHosts()
    if (hosts >= MIN_HOSTS) {
      break
    }
    const target = host.region.steps + CHUNK_STEPS
    while (host.region.steps < target) {
      host.region.step()
    }
  }
  source = host.snapshot().frame
}, 120_000)

describe('planet and moon counts read the memoised spec', () => {
  test('the fixture frame has planet-bearing hosts and matches a plain systemOfStar loop', () => {
    const plain = plainCounts(source, worldSeed)
    expect(hosts).toBeGreaterThanOrEqual(MIN_HOSTS)
    expect(plain.planets).toBeGreaterThan(0)
    expect(countPlanetsAndMoons(source, worldSeed)).toEqual(plain)
    expect(countPlanets(source, worldSeed)).toBe(plain.planets)
    expect(countMoons(source, worldSeed)).toBe(plain.moons)
  })

  test('a second world seed does not get the first seed specs', () => {
    const other = worldSeed + 1
    const first = plainCounts(source, worldSeed)
    const second = plainCounts(source, other)
    expect(second).not.toEqual(first)
    expect(countPlanetsAndMoons(source, worldSeed)).toEqual(first)
    expect(countPlanetsAndMoons(source, other)).toEqual(second)
    expect(countPlanetsAndMoons(source, worldSeed)).toEqual(first)
  })
})
