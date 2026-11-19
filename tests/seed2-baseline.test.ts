import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { runProfile } from '../src/bench/profileRun'

interface BaselineFixture {
  seed: number
  threads: number
  checkpoints: { simTime: number; bodies: number; hash: string }[]
}

const fixture: BaselineFixture = JSON.parse(readFileSync(new URL('./fixtures/seed2-checkpoints.json', import.meta.url), 'utf8'))

describe('seed 2 baseline, default universe', () => {
  test('the 60 s checkpoint hash matches the recorded fixture', () => {
    const run = runProfile({ seed: fixture.seed, duration: 60, runtime: 'test', checkpointS: 60, threads: fixture.threads, cosmos: false })
    const expected = fixture.checkpoints.find((cp) => cp.simTime === 60)
    if (expected === undefined) {
      throw new Error('fixture has no 60 s checkpoint')
    }
    expect(run.checkpoints.length).toBe(1)
    const [checkpoint] = run.checkpoints
    expect(checkpoint?.bodies).toBe(expected.bodies)
    expect(checkpoint?.hash).toBe(expected.hash)
  }, 60_000)
})
