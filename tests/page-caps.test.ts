import { describe, expect, test } from 'bun:test'
import { WORLD_ANNOUNCE_CAP, WORLD_COOLDOWN_MS, WorldWatch, type WorldCandidateLike } from '../src/ui/feedPolicy'
import { RogueCauses, ROGUE_CAUSE_CAP } from '../src/ui/rogueCauses'

function candidates(from: number, to: number): WorldCandidateLike[] {
  return Array.from({ length: to - from }, (_, k) => ({ id: from + k, bestIndex: 0 }))
}

describe('WorldWatch bounds its announcement memory', () => {
  test('announced ids are capped, and expired ones are forgotten', () => {
    const watch = new WorldWatch()
    watch.observe([], 0)
    const fresh = watch.observe(candidates(0, WORLD_ANNOUNCE_CAP + 500), 1000)
    expect(fresh.length).toBe(WORLD_ANNOUNCE_CAP + 500)
    expect(watch.tracked).toBe(WORLD_ANNOUNCE_CAP)
    watch.observe([], 1000 + WORLD_COOLDOWN_MS + 1000)
    expect(watch.tracked).toBe(0)
  })
})

describe('RogueCauses bounds its planet-loss causes', () => {
  test('the cap evicts the least recently read cause first', () => {
    const causes = new RogueCauses(2)
    causes.record(1, 0, { cause: 'a', rogue: false })
    causes.record(1, 1, { cause: 'b', rogue: false })
    expect(causes.get(1, 0)?.cause).toBe('a')
    causes.record(1, 2, { cause: 'c', rogue: true })
    expect(causes.size).toBe(2)
    expect(causes.get(1, 1)).toBeUndefined()
    expect(causes.get(1, 0)?.cause).toBe('a')
    expect(causes.get(1, 2)?.rogue).toBe(true)
  })

  test('the default cap bounds a long run of strips', () => {
    const causes = new RogueCauses()
    for (let i = 0; i < ROGUE_CAUSE_CAP + 300; i++) {
      causes.record(i, 0, { cause: 'ejected', rogue: false })
    }
    expect(causes.size).toBe(ROGUE_CAUSE_CAP)
    expect(causes.get(0, 0)).toBeUndefined()
  })
})
