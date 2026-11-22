import { afterEach, describe, expect, test } from 'bun:test'
import { configUniverseDefaults, LEGACY_UNIVERSE_NOTICE } from '../src/save/boot'
import { memoryStorage, writeIndex } from '../src/save/db'
import { SAVE_FORMAT, SIM_FINGERPRINT, type SaveIndexEntry, type UniverseOptions } from '../src/save/format'
import { bootSaves, type StartEnv } from '../src/save/startup'
import type { BootPlan } from '../src/save/boot'

const globals = globalThis as unknown as Record<string, unknown>
const DEFAULTS = configUniverseDefaults()

function entry(seed: number, key: string, savedAt: number, options: UniverseOptions | Record<string, unknown> = DEFAULTS): SaveIndexEntry {
  return {
    key,
    seed,
    options: options as UniverseOptions,
    savedAt,
    steps: 9000,
    format: SAVE_FORMAT,
    fingerprint: SIM_FINGERPRINT,
    summary: { simTime: 300, epochTime: 300, stars: 10, galaxies: 1, habitable: 0, yourStars: 0, heading: 'h' },
  }
}

async function bootWith(search: string, index: SaveIndexEntry[]): Promise<{ plan: BootPlan; env: StartEnv }> {
  const local = memoryStorage()
  writeIndex(local, index)
  globals.window = { localStorage: local, sessionStorage: memoryStorage() }
  globals.location = { search }
  return new Promise((resolve) => {
    void bootSaves((plan, env) => resolve({ plan, env }))
  })
}

afterEach(() => {
  delete globals.window
  delete globals.location
})

describe('a save of the legacy universe is not resumed', () => {
  const legacy = entry(2, '2.e27414f3', 5, { ...DEFAULTS, cosmos: false })

  test('a seed URL that finds it starts that seed fresh in the expanding box, with a short notice', async () => {
    const { plan, env } = await bootWith('?seed=2', [legacy])
    expect(plan.kind).toBe('fresh')
    expect(plan.kind === 'fresh' && plan.seed).toBe(2)
    expect(env.notice).toBe(LEGACY_UNIVERSE_NOTICE)
  })

  test('a bare URL whose newest save is the legacy one starts fresh with the notice and never resumes it', async () => {
    const { plan, env } = await bootWith('', [legacy])
    expect(plan.kind).toBe('fresh')
    expect(env.notice).toBe(LEGACY_UNIVERSE_NOTICE)
  })
})
