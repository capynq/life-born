import { describe, expect, test } from 'bun:test'
import { WORLD_WAR_NAMES } from '../src/features/worlds/frame'
import { NONE, WAR_KIND } from '../src/systems/world/config'
import { exportWorld, importWorld } from '../src/systems/world/state'
import { frontRegions } from '../src/systems/world/wars'
import type { War } from '../src/systems/world/types'
import { leapYear, newRun, tickByTick } from './helpers/worldRun'

const RUNS: [string, number][] = [['temperate', 1], ['temperate', 2], ['temperate', 3], ['temperate', 4], ['temperate', 7], ['temperate', 8], ['temperate', 9], ['desert', 9]]

interface Seen {
  born: number
  borderOrGreat: number
  civil: number
  validAtStart: number
  validAfter: number
  checked: number
  tookObjective: number
  foughtBack: number
  stuck: number
  held: number
  attackers: number
}

/* LB-133: where a war is fought before it takes a region, and which side opened it. Every war of four model runs is read at its first tick and after each tick of its own. */
function watched(): Seen {
  const seen: Seen = { born: 0, borderOrGreat: 0, civil: 0, validAtStart: 0, validAfter: 0, checked: 0, tookObjective: 0, foughtBack: 0, stuck: 0, held: 0, attackers: 0 }
  for (const [cls, seed] of RUNS) {
    const run = newRun(cls, seed)
    const before = new Map<War, number>()
    const mark = new Uint8Array(run.world.owner.length)
    tickByTick(run, leapYear(cls, seed) + 1, () => {
      const s = run.world
      frontRegions(s, run.land, mark)
      for (const w of s.wars) {
        const known = before.get(w)
        const fought = w.fought ?? -1
        if (known === undefined) {
          seen.born++
          const a = s.countries[w.a]
          const b = s.countries[w.b]
          if (w.kind === WAR_KIND.civil) {
            seen.civil++
            expect(w.attacker).toBe(w.b)
            expect(b.parent).toBe(w.a)
          } else {
            seen.borderOrGreat++
            expect(w.attacker).toBe(b.aggr > a.aggr ? w.b : w.a)
          }
          seen.attackers += w.attacker === w.a || w.attacker === w.b ? 1 : 0
          seen.validAtStart += fought >= 0 && (s.owner[fought] === w.a || s.owner[fought] === w.b) ? 1 : 0
        } else if (known >= 0) {
          seen.checked++
          const took = s.takenAt[known] === s.warAt && w.pushAt === s.warAt
          if (took) {
            seen.tookObjective++
            seen.foughtBack += fought === known ? 1 : 0
            expect(w.gainedA + w.gainedB).toBeGreaterThan(0)
          } else if (fought === known) {
            seen.stuck++
          } else {
            seen.held++
          }
          seen.validAfter += fought < 0 || mark[fought] === 1 ? 1 : 0
        }
        before.set(w, fought)
      }
      for (const w of before.keys()) {
        if (!s.wars.includes(w)) {
          before.delete(w)
        }
      }
    })
  }
  return seen
}

const seen = watched()

describe('the front a war is fought over, and its attacker', () => {
  test('the model runs give wars of every kind to read', () => {
    expect(seen.born).toBeGreaterThan(10)
    expect(seen.civil).toBeGreaterThan(0)
    expect(seen.borderOrGreat).toBeGreaterThan(0)
    expect(seen.attackers).toBe(seen.born)
  })

  test('every war has a region it is fought over from its first tick, on its own front', () => {
    expect(seen.validAtStart / seen.born).toBeGreaterThan(0.97)
  })

  test('the objective is tried first: when a pass takes it the war picks again, otherwise it stays', () => {
    expect(seen.checked).toBeGreaterThan(20)
    expect(seen.tookObjective).toBeGreaterThan(0)
    /* A region just taken may be the next pick again, when the loser's best chance is to take it back. */
    expect(seen.foughtBack).toBeLessThan(seen.tookObjective / 5)
    expect(seen.stuck).toBeGreaterThan(0)
    expect(seen.validAfter / seen.checked).toBeGreaterThan(0.9)
  })

  test('ships in the war table after the last taken region, and an older war reads with the attacker from its sides and no objective', () => {
    expect(WORLD_WAR_NAMES.slice(-4)).toEqual(['push', 'pushAt', 'fought', 'attacker'])
    const run = newRun('temperate', 2)
    tickByTick(run, leapYear('temperate', 2) + 1)
    const s = run.world
    const war: War = { a: 1, b: 2, kind: WAR_KIND.border, start: 10, end: 99, gainedA: 0, gainedB: 0, fellA: 0, fellB: 0, push: -1, pushAt: -1, fought: 5, attacker: 2 }
    s.wars.push(war)
    const data = exportWorld(s)
    const old = (data.wars as Record<string, unknown>[]).at(-1)!
    delete old.fought
    delete old.attacker
    const back = importWorld(data).wars.at(-1)!
    expect(back.fought).toBe(-1)
    expect([back.a, back.b]).toContain(back.attacker ?? -1)
    expect(NONE).toBeGreaterThan(back.a)
    const kept = importWorld(exportWorld(s)).wars.at(-1)!
    expect([kept.fought, kept.attacker]).toEqual([5, 2])
  })
})
