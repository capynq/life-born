import { expect, test } from 'bun:test'
import { GAME_SIM, ROGUE } from '../src/config'
import { SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { captureHost, isLost } from '../src/features/planetSystems/record'
import { releaseAll } from '../src/features/planetSystems/release'
import { packSimState, unpackSimState } from '../src/save/packed'
import { Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems/seed'
import { SimHost } from '../src/worker/simHost'
import { FIXTURE_600, openSave } from './helpers/civSim'
import { digestsOf } from './helpers/handPowers'

const SAVED_AT = 30
const TIMEOUT = 300_000

function run(host: SimHost, seconds: number): void {
  for (let k = Math.round(seconds / GAME_SIM.dt); k > 0; k--) {
    host.region.step()
  }
}

function records(host: SimHost): [number, SystemRecord][] {
  return [...host.region.component<SystemRecord>(SYSTEM_COMPONENT).entries()].sort((a, b) => a[0] - b[0])
}

/* Throws every wide giant still held off its orbit, and gives the ids of those that now fly free. */
function loosen(host: SimHost): number[] {
  const { region } = host
  const wideAt = (record: SystemRecord) => systemOfStar(region.seed, record.sysId).planets.find((planet) => planet.wide === true)
  const before = new Set(records(host).map(([id]) => id))
  for (const [id, record] of records(host)) {
    const at = region.bodies.indexOf(id)
    const wide = wideAt(record)
    if (at >= 0 && region.bodies.kind[at] === Kind.Star && wide !== undefined && !isLost(record, wide)) {
      releaseAll(region, captureHost(region, at), 'pass', 1, null)
    }
  }
  return records(host).filter(([id, record]) => !before.has(id) && record.rogueIdx === wideAt(record)?.index).map(([id]) => id)
}

test('a save while a thrown-off giant is still sheltered runs on like the unsaved run, packed or not', async () => {
  const host = openSave(FIXTURE_600)
  const { bodies } = host.region
  const loosed = loosen(host)
  run(host, SAVED_AT)
  const sheltered = loosed.filter((id) => bodies.indexOf(id) >= 0 && bodies.age[bodies.indexOf(id)] < ROGUE.wideShelter)
  expect(sheltered.length).toBeGreaterThan(0)
  const save = host.takeSave(0)
  const plain = structuredClone(save)
  const packed = await unpackSimState(packSimState(structuredClone(save) as never))
  const back = [plain, packed].map((resume) => new SimHost({ seed: host.region.seed, threads: 0, resume: resume as never }))
  for (const seconds of [ROGUE.wideShelter - SAVED_AT - 10, 20, 40]) {
    run(host, seconds)
    for (const resumed of back) {
      run(resumed, seconds)
      expect(digestsOf(resumed)).toEqual(digestsOf(host))
      expect(records(resumed)).toEqual(records(host))
    }
  }
}, TIMEOUT)
