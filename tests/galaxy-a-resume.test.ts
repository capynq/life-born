import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { civDigestOf } from '../src/features/civs'
import { lifeDigestOf, planetLifeDigestOf } from '../src/features/life'
import type { RemnantLedger } from '../src/features/remnantLimits'
import type { Snapshot } from '../src/engine/snapshot'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'
import { applyEachPower, digestsOf } from './helpers/handPowers'

const SEED = 1
const SAVE_STEP = 23_400
const RESUME_STEP = 25_200
const TIMEOUT = 300_000
const LIFE_DIGEST = 'c36c873d89a32ce1'
const PLANET_LIFE_DIGEST = '3a6704f240f5b7ce'
const CIV_DIGEST = 'bcbc401d28a6e031'
const HAND_DIGEST = 'fe3c874de21a19c1'

interface Sticky {
  home: Record<number, number>
  incumbent: Record<number, number>
  rival: Record<number, [number, number]>
}

function galaxyHost(resume?: { snapshot: Snapshot; host: { jetLastAt: [number, number][] } }): SimHost {
  return new SimHost({ seed: SEED, threads: 0, resume })
}

function runTo(host: SimHost, steps: number): void {
  while (host.region.steps < steps) {
    host.region.step()
  }
}

function stickySizes(state: Record<string, unknown>): { home: number; incumbent: number; rival: number } {
  const sticky = state.smbhSticky as Sticky | undefined
  return {
    home: Object.keys(sticky?.home ?? {}).length,
    incumbent: Object.keys(sticky?.incumbent ?? {}).length,
    rival: Object.keys(sticky?.rival ?? {}).length,
  }
}

function canonical(_key: string, value: unknown): unknown {
  if (value instanceof Set) {
    return { __set: [...value] }
  }
  if (value instanceof Map) {
    return { __map: [...value] }
  }
  if (Object.is(value, -0)) {
    return '__negzero'
  }
  return value
}

function featureDigest(state: Record<string, unknown>): string {
  const text = JSON.stringify(
    Object.keys(state)
      .filter((key) => key !== 'collisions')
      .sort()
      .map((key) => [key, state[key]]),
    canonical,
  )
  return createHash('sha256').update(text).digest('hex')
}

const LONG = process.env.LONG_GOLDEN === '1'

describe('galaxy A resume is exact with sticky holes and escaped mass', () => {
  test.skipIf(!LONG)('a save at 23,400 steps (13 sim-min) continued to 25,200 matches the straight run', () => {
    const live = galaxyHost()
    live.handle({ type: 'command', command: { type: 'bang' } })
    runTo(live, SAVE_STEP)
    const save = structuredClone(live.takeSave(0))
    const forPowers = structuredClone(save)

    const atSave = stickySizes(save.snapshot.featureState)
    const escapedAtSave = (save.snapshot.featureState.remnantLimits as RemnantLedger).escaped
    expect(atSave.home).toBeGreaterThan(0)
    expect(atSave.incumbent).toBeGreaterThan(0)
    expect(escapedAtSave).toBeGreaterThan(0)

    runTo(live, RESUME_STEP)
    const expectedHash = bodyStateHash(live.region.bodies)
    expect(expectedHash).toBe('c80c858cdc4c4a30')
    const expectedFeatures = featureDigest(live.region.featureState)
    const expectedLife = lifeDigestOf(live.region)
    expect(planetLifeDigestOf(live.region)).toBe(PLANET_LIFE_DIGEST)
    expect(expectedLife).toBe(LIFE_DIGEST)
    const expectedCivs = civDigestOf(live.region)
    expect(expectedCivs).toBe(CIV_DIGEST)

    const resumed = galaxyHost({ snapshot: save.snapshot, host: save.host })
    expect(resumed.region.steps).toBe(SAVE_STEP)
    runTo(resumed, RESUME_STEP)
    expect(resumed.region.steps).toBe(RESUME_STEP)
    expect(bodyStateHash(resumed.region.bodies)).toBe(expectedHash)
    expect(featureDigest(resumed.region.featureState)).toBe(expectedFeatures)
    expect(lifeDigestOf(resumed.region)).toBe(expectedLife)
    expect(civDigestOf(resumed.region)).toBe(expectedCivs)

    /* LB-8's hand on the same save: one comet, one shield and one climate step, a save after them, and its resume; the hand writes no body. */
    const powered = galaxyHost({ snapshot: forPowers.snapshot, host: forPowers.host })
    applyEachPower(powered)
    const poweredSave = structuredClone(powered.takeSave(0))
    runTo(powered, RESUME_STEP)
    const expectedPowered = digestsOf(powered)
    const again = galaxyHost({ snapshot: poweredSave.snapshot, host: poweredSave.host })
    runTo(again, RESUME_STEP)
    expect(digestsOf(again)).toEqual(expectedPowered)
    expect({ bodies: expectedPowered.bodies, hand: expectedPowered.hand }).toEqual({ bodies: expectedHash, hand: HAND_DIGEST })
  }, TIMEOUT)
})
