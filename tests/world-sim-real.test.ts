import { describe, expect, test } from 'bun:test'
import { setWorldsBudget, setWorldsForced, worldDigestOf, worldsStateOf } from '../src/features/worlds'
import { SimHost } from '../src/worker/simHost'
import { FIXTURE_COARSE, FIXTURE_MINDS, openSave, worldOf } from './helpers/civSim'
import { pinsOf, plainTo } from './helpers/worldSim'

const TIMEOUT = 600_000
const LONG = process.env.LONG_GOLDEN === '1'

type Arm = (host: SimHost) => void

const ARMS: Record<string, Arm> = {
  plain: () => {},
  one: (host) => setWorldsBudget(host.region, 1),
  unlimited: (host) => setWorldsBudget(host.region, Infinity),
  forced: (host) => setWorldsForced(host.region, true),
}

function armsOn(open: () => SimHost, steps: number, names: string[]): Map<string, ReturnType<typeof pinsOf>> {
  const out = new Map<string, ReturnType<typeof pinsOf>>()
  for (const name of names) {
    const host = open()
    ARMS[name](host)
    plainTo(host, host.region.steps + steps)
    out.set(name, pinsOf(host))
  }
  return out
}

describe('real civs from the sim, resumed from saves', () => {
  test('the minds fixture: every schedule and a mid-run save give one digest', () => {
    const steps = 600
    const pins = armsOn(() => openSave(FIXTURE_MINDS), steps, ['plain', 'one', 'unlimited', 'forced'])
    const half = openSave(FIXTURE_MINDS)
    setWorldsBudget(half.region, 1)
    plainTo(half, half.region.steps + steps / 2)
    expect(worldsStateOf(half.region).records.some((r) => r.world.queue.length > 0 || r.world.year < worldOf(half).civYear - 1)).toBe(true)
    const save = half.takeSave(0)
    const back = new SimHost({ seed: half.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    plainTo(back, back.region.steps + steps / 2)
    pins.set('resumed', pinsOf(back))
    const plain = pins.get('plain')!
    expect(plain.worlds).not.toBe('none')
    for (const [name, p] of pins) {
      expect({ name, ...p }).toEqual({ name, ...plain })
    }
  }, TIMEOUT)

  test('the coarse fixture: each live home civ has a world record, and budget 1 and forced give one digest', () => {
    const probe = openSave(FIXTURE_COARSE)
    const w = worldOf(probe)
    const records = worldsStateOf(probe.region).records
    const homes = w.live.filter((id) => {
      const civ = w.civs[id]
      return civ.parent < 0 && civ.slot >= 0 && (civ.seatLight ?? civ.home) === civ.home && (civ.seatSlot ?? civ.slot) === civ.slot
    })
    const standing = records.filter((r) => r.ended < 0).map((r) => r.civ)
    expect(standing.length).toBeGreaterThan(10)
    expect(standing.sort((a, b) => a - b)).toEqual(homes.sort((a, b) => a - b))
    const pins = armsOn(() => openSave(FIXTURE_COARSE), 150, ['plain', 'one', 'forced'])
    const plain = pins.get('plain')!
    for (const [name, p] of pins) {
      expect({ name, ...p }).toEqual({ name, ...plain })
    }
  }, TIMEOUT)

  test.if(LONG)('a fresh seed 2 to past its first minds: the default and budget 1 with a save and resume give one digest (about 6 min)', () => {
    const goal = 2_700 * 30
    const fresh = (): SimHost => {
      const host = new SimHost({ seed: 2, threads: 0 })
      host.handle({ type: 'command', command: { type: 'bang' } })
      return host
    }
    const plain = fresh()
    plainTo(plain, goal)
    const pins = pinsOf(plain)
    expect(worldsStateOf(plain.region).records.length).toBeGreaterThan(0)
    const one = fresh()
    setWorldsBudget(one.region, 1)
    while (worldsStateOf(one.region).records.length === 0 && one.region.steps < goal) {
      one.region.step()
    }
    plainTo(one, one.region.steps + 20)
    const save = one.takeSave(0)
    const back = new SimHost({ seed: 2, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    setWorldsBudget(back.region, 1)
    plainTo(back, goal)
    expect(pinsOf(back)).toEqual(pins)
    expect(worldDigestOf(plain.region)).toBe(pins.worlds)
  }, 1_800_000)
})
