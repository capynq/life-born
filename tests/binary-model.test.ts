import { describe, expect, test } from 'bun:test'
import { BINARY } from '../src/config'
import { createGameRegion, SimHost } from '../src/worker/simHost'
import { frameTransferables } from '../src/worker/protocol'
import { initMessage } from '../src/worker/client'
import { parseBinaries } from '../src/ui/params'
import { bodyStateHash } from '../src/sim/stateHash'
import { starLight } from '../src/systems/star'
import {
  binaryFraction,
  isBinary,
  keepsPlanet,
  novaThreshold,
  pairOf,
  regimeOf,
  rocheLobe,
  stableRange,
  systemLight,
  type BinaryStar,
  type Regime,
} from '../src/systems/binary'

const SEED = 2
const IDS = 10_000

function binaryPairs(mass: number, count: number): BinaryStar[] {
  const out: BinaryStar[] = []
  for (let id = 1; id <= count; id++) {
    const pair = pairOf(SEED, id, mass)
    if (pair.binary) {
      out.push(pair)
    }
  }
  return out
}

describe('binary fraction by mass', () => {
  test('follows the knots 0.25 below 4, 0.45 at 12, 0.70 from 30 up', () => {
    expect(binaryFraction(2)).toBe(0.25)
    expect(binaryFraction(4)).toBeCloseTo(0.25, 12)
    expect(binaryFraction(12)).toBeCloseTo(0.45, 12)
    expect(binaryFraction(30)).toBeCloseTo(0.7, 12)
    expect(binaryFraction(50)).toBeCloseTo(0.7, 12)
  })

  test('the drawn fraction is within 3 points of the target over 10000 ids', () => {
    for (const mass of [2, 6, 12, 20, 30]) {
      let count = 0
      for (let id = 1; id <= IDS; id++) {
        if (isBinary(SEED, id, mass)) {
          count++
        }
      }
      expect(Math.abs(count / IDS - binaryFraction(mass))).toBeLessThanOrEqual(0.03)
    }
  })

  test('the choice is deterministic per id and seed', () => {
    for (let id = 1; id <= 500; id++) {
      expect(pairOf(SEED, id, 12)).toEqual(pairOf(SEED, id, 12))
    }
    const again = Array.from({ length: 500 }, (_, i) => isBinary(SEED, i + 1, 12))
    const first = Array.from({ length: 500 }, (_, i) => isBinary(SEED, i + 1, 12))
    expect(again).toEqual(first)
    expect(Array.from({ length: 500 }, (_, i) => isBinary(SEED + 1, i + 1, 12))).not.toEqual(first)
  })
})

describe('mass split and twins', () => {
  test('A + B equals the birth mass to 1e-12, with A the heavier component', () => {
    for (const mass of [4, 12, 30]) {
      for (const pair of binaryPairs(mass, 2000)) {
        expect(Math.abs(pair.mA + pair.mB - mass)).toBeLessThan(1e-12)
        expect(pair.mA).toBeGreaterThanOrEqual(pair.mB)
        expect(pair.q).toBeGreaterThanOrEqual(BINARY.minMassRatio)
        expect(pair.q).toBeLessThanOrEqual(1)
      }
    }
  })

  test('about 20% of pairs are twins with equal masses', () => {
    const pairs = binaryPairs(12, IDS)
    const twins = pairs.filter((pair) => pair.q === 1).length
    expect(Math.abs(twins / pairs.length - BINARY.twinFraction)).toBeLessThanOrEqual(0.03)
  })

  test('separation regimes follow the 15 / 50 / 35 split and stay in their ranges', () => {
    const counts: Record<Regime, number> = { close: 0, mid: 0, wide: 0 }
    for (let id = 1; id <= IDS; id++) {
      counts[regimeOf(SEED, id)]++
    }
    expect(Math.abs(counts.close / IDS - 0.15)).toBeLessThanOrEqual(0.03)
    expect(Math.abs(counts.mid / IDS - 0.5)).toBeLessThanOrEqual(0.03)
    expect(Math.abs(counts.wide / IDS - 0.35)).toBeLessThanOrEqual(0.03)
    for (const pair of binaryPairs(12, 2000)) {
      const range = BINARY.separation[pair.regime]
      expect(pair.a0).toBeGreaterThanOrEqual(range.min)
      expect(pair.a0).toBeLessThanOrEqual(range.max)
      expect(pair.e).toBeLessThanOrEqual(BINARY.maxEccentricity)
      if (pair.regime === 'close') {
        expect(pair.e).toBe(0)
      }
    }
  })
})

describe('planet ranges', () => {
  test('close pairs keep planets outside 3a and drop the inner ones', () => {
    const range = stableRange(0.1, 0, 'close')
    expect(keepsPlanet(range, 0.31)).toBe(true)
    expect(keepsPlanet(range, 0.29)).toBe(false)
  })

  test('wide pairs keep planets inside 0.3a', () => {
    const range = stableRange(100, 0.2, 'wide')
    expect(keepsPlanet(range, 23)).toBe(true)
    expect(keepsPlanet(range, 25)).toBe(false)
  })

  test('mid pairs use the same S-type limit as wide pairs', () => {
    expect(stableRange(10, 0.1, 'mid')).toEqual(stableRange(10, 0.1, 'wide'))
  })
})

describe('Roche lobe and light', () => {
  test('equal masses give the Eggleton fraction of 0.379 of the separation', () => {
    expect(rocheLobe(1, 1, 1)).toBeCloseTo(0.379, 3)
    expect(rocheLobe(10, 1, 1)).toBeCloseTo(3.79, 2)
  })

  test('a twin close pair shines with twice the light of one star', () => {
    expect(systemLight(12, 12, 'close', 'pair')).toBeCloseTo(2 * starLight(12).lum, 9)
  })

  test('single stars and wide or mid pairs give the light of the primary only', () => {
    expect(systemLight(12, 0, 'close', 'single')).toBe(starLight(12).lum)
    expect(systemLight(12, 12, 'wide', 'pair')).toBe(starLight(12).lum)
    expect(systemLight(12, 12, 'mid', 'accreting')).toBe(starLight(12).lum)
  })

  test('the nova threshold is the reference shell at the chandrasekhar core and grows for lighter cores', () => {
    expect(novaThreshold(BINARY.chandra)).toBeCloseTo(BINARY.shellRef, 12)
    expect(novaThreshold(BINARY.chandra / 2)).toBeCloseTo(8 * BINARY.shellRef, 12)
  })
})

describe('binaries flag plumbing', () => {
  test('the URL parameter maps to true, false, or unset', () => {
    expect(parseBinaries('?binaries=1')).toBe(true)
    expect(parseBinaries('?binaries=0')).toBe(false)
    expect(parseBinaries('?seed=2')).toBeUndefined()
  })

  test('worker init carries the flag through', () => {
    expect(initMessage(SEED, { binaries: true }).binaries).toBe(true)
    expect(initMessage(SEED, {}).binaries).toBeUndefined()
  })

  test('the feature is installed only when the flag is on', () => {
    expect(createGameRegion(SEED, { threads: 0, binaries: false }).installed).not.toContain('binaries')
    expect(createGameRegion(SEED, { threads: 0 }).installed).toContain('binaries')
    expect(createGameRegion(SEED, { threads: 0, binaries: true }).installed).toContain('binaries')
  })

  test('with the flag on the skeleton leaves the universe bit-identical', () => {
    const off = createGameRegion(SEED, { threads: 0 })
    const on = createGameRegion(SEED, { threads: 0, binaries: true })
    off.enqueue({ type: 'bang' })
    on.enqueue({ type: 'bang' })
    for (let s = 0; s < 300; s++) {
      off.step()
      on.step()
    }
    expect(bodyStateHash(on.bodies)).toBe(bodyStateHash(off.bodies))
  }, 60_000)

  test('frame pair columns exist, are transferred, and are all zero with the flag off', () => {
    const host = new SimHost({ seed: SEED, threads: 0, budgetMs: Infinity })
    host.handle({ type: 'command', command: { type: 'bang' } })
    const { frame } = host.tick(4000)
    expect(frame.count).toBeGreaterThan(0)
    const n = frame.count
    for (const column of [frame.pairStage, frame.pairMassA, frame.pairMassB, frame.pairSep]) {
      expect(column.length).toBeGreaterThanOrEqual(n)
      expect(Array.from(column.subarray(0, n)).every((value) => value === 0)).toBe(true)
    }
    const buffers: ArrayBufferLike[] = frameTransferables(frame)
    for (const column of [frame.pairStage, frame.pairMassA, frame.pairMassB, frame.pairSep]) {
      expect(buffers.includes(column.buffer)).toBe(true)
    }
  }, 60_000)
})
