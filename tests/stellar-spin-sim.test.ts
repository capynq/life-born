import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { deserialize } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import { GAME_SIM } from '../src/config'
import { HOLE_FEED_ID, holeFeed, spinOn } from '../src/features/stellarSpin'
import { Kind } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import type { SaveRecord } from '../src/save/format'
import { isOlderUniverse, upgradeRecord } from '../src/save/migrate'
import { createGameRegion, openSimHost, SimHost } from '../src/worker/simHost'

const TIMEOUT = 600_000
const NEUTRAL_SECONDS = 120
const NEUTRAL_SEEDS = process.env.LONG_GOLDEN === '1' ? [1, 2, 3] : [1]
const SAVE_STEP = 1800
const RESUME_STEP = 2400
const OLD_FIXTURE = new URL('./fixtures/save-0d09c47.v8.gz', import.meta.url).pathname

function rotationById(host: SimHost): Map<number, [number, number]> {
  const { bodies } = host.region
  const out = new Map<number, [number, number]>()
  for (let i = 0; i < bodies.count; i++) {
    out.set(bodies.id[i], [bodies.rot[i], bodies.rotAge[i]])
  }
  return out
}

describe('stellar spin in the sim (LB-77)', () => {
  for (const seed of NEUTRAL_SEEDS) {
    test(`on and disabled give the same body state at ${NEUTRAL_SECONDS} s (seed ${seed})`, () => {
      const on = createGameRegion(seed, { threads: 0 })
      const off = createGameRegion(seed, { threads: 0, disable: ['stellarSpin'] })
      on.enqueue({ type: 'bang' })
      off.enqueue({ type: 'bang' })
      const total = Math.round(NEUTRAL_SECONDS / GAME_SIM.dt)
      for (let s = 0; s < total; s++) {
        on.step()
        off.step()
      }
      let spun = 0
      let stars = 0
      for (let i = 0; i < on.bodies.count; i++) {
        if (on.bodies.kind[i] === Kind.Star) {
          stars++
          spun += on.bodies.rot[i] !== 0 ? 1 : 0
        }
        expect(off.bodies.rot[i]).toBe(0)
      }
      expect(stars).toBeGreaterThan(0)
      expect(spun).toBe(stars)
      expect(bodyStateHash(on.bodies)).toBe(bodyStateHash(off.bodies))
    }, TIMEOUT)
  }

  test('save and resume keep rot, rotAge and holeFeed exactly', () => {
    const live = new SimHost({ seed: 2, threads: 0 })
    live.handle({ type: 'command', command: { type: 'bang' } })
    while (live.region.steps < SAVE_STEP) {
      live.region.step()
    }
    const feed = holeFeed(live.region)
    feed.rate[987654] = 0.37
    feed.at[987654] = live.region.time - 0.25
    feed.lz[987654] = -1.5
    const save = structuredClone(live.takeSave(0))
    const atSave = rotationById(live)
    expect([...atSave.values()].some(([rot]) => rot !== 0)).toBe(true)

    const resumed = new SimHost({ seed: 2, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    expect(resumed.region.steps).toBe(SAVE_STEP)
    expect(rotationById(resumed)).toEqual(atSave)
    expect(holeFeed(resumed.region)).toEqual(holeFeed(live.region))

    while (live.region.steps < RESUME_STEP) {
      live.region.step()
    }
    while (resumed.region.steps < RESUME_STEP) {
      resumed.region.step()
    }
    expect(rotationById(resumed)).toEqual(rotationById(live))
    expect(holeFeed(resumed.region)).toEqual(holeFeed(live.region))
    expect(bodyStateHash(resumed.region.bodies)).toBe(bodyStateHash(live.region.bodies))
  }, TIMEOUT)

  test('an old save loads with rot 0, a fresh holeFeed, and spins its new stars', () => {
    const record = deserialize(gunzipSync(readFileSync(OLD_FIXTURE))) as SaveRecord
    const upgraded = upgradeRecord(record).record
    const opened = openSimHost({ seed: record.seed, threads: 0, metals: upgraded.options.metals, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    const { host } = opened
    expect(host.migrated?.missingFeatureState).toContain(HOLE_FEED_ID)
    expect(spinOn(host.region)).toBe(true)
    const { bodies } = host.region
    const before = new Set<number>()
    for (let i = 0; i < bodies.count; i++) {
      expect(bodies.rot[i]).toBe(0)
      before.add(bodies.id[i])
    }
    for (let i = 0; i < 600; i++) {
      host.region.step()
    }
    let born = 0
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] === Kind.Star && !before.has(bodies.id[i])) {
        born++
        expect(bodies.rot[i]).not.toBe(0)
      }
    }
    expect(born).toBeGreaterThan(0)
  }, TIMEOUT)
})
