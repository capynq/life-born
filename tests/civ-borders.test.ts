import { describe, expect, test } from 'bun:test'
import { CivChronicle } from '../src/app/civChronicle'
import { yearOfStep } from '../src/engine/civClock'
import type { SimEvent } from '../src/engine/events'
import { OPTION, RELATION, TP } from '../src/systems/civ/config'
import { advance } from '../src/systems/civ/loop'
import { createWorld, pairKey } from '../src/systems/civ/world'
import { foundingPlan, galaxyGraph, queuePlan, STEPS_PER_MIN } from './helpers/civGraph'

const PAIR = 1048576

/* The model's own events, as the page hears them (features/civs/events.ts), fed to the page's chronicle: every border the page draws is a pair the model holds as a border, and every contact it names is the one the model's turning point was about, also for a civ that met two others in one year. */
describe('borders on the map come from the model’s border relations (LB-124)', () => {
  test('a long run of a crowded galaxy: each inferred border is a model border; each contact answer names the civ the model chose about', () => {
    const seed = 5
    const g = galaxyGraph(seed)
    const w = createWorld(seed, g, 33 * STEPS_PER_MIN - 5)
    const chronicle = new CivChronicle()
    const named: { civ: number; year: number }[] = []
    const sameYear = new Map<string, number>()
    const send = (e: unknown): void => chronicle.noteEvent(e as SimEvent)
    w.sink = (kind, civ, year, a, b) => {
      if (kind === 'contact') {
        const key = `${civ}|${year}`
        sameYear.set(key, (sameYear.get(key) ?? 0) + 1)
        send({ type: 'civContact', civ, year, other: a })
      } else if (kind === 'tpOpen') {
        send({ type: 'civTurn', civ, year, tp: a, option: -1 })
      } else if (kind === 'tpDecide') {
        send({ type: 'civTurn', civ, year, tp: a, option: b })
        if (a === TP.contact) {
          named.push({ civ, year })
        }
      }
    }
    queuePlan(w, foundingPlan(seed, g, 120), yearOfStep)
    advance(w, yearOfStep(160 * STEPS_PER_MIN))
    expect(named.length).toBeGreaterThan(5)
    const twice = named.filter(({ civ, year }) => (sameYear.get(`${civ}|${year - 1}`) ?? 0) >= 2 || [...sameYear.keys()].some((k) => k.startsWith(`${civ}|`) && (sameYear.get(k) ?? 0) >= 2)).length
    let exact = 0
    for (const { civ, year } of named) {
      const turn = chronicle.turnsOf(civ).find((t) => t.tp === TP.contact && t.year === year)
      const cause = w.civs[civ].tpCause[TP.contact]
      if (turn !== undefined && turn.other === cause) {
        exact++
      }
    }
    expect(exact).toBe(named.length)
    let modelBorders = 0
    for (const relation of w.pairs.values()) {
      modelBorders += relation === RELATION.border ? 1 : 0
    }
    for (const key of chronicle.borders) {
      expect(w.pairs.get(pairKey(Math.floor(key / PAIR), key % PAIR))).toBe(RELATION.border)
    }
    const answered = named.filter(({ civ, year }) => chronicle.turnsOf(civ).some((t) => t.tp === TP.contact && t.year === year && t.option === OPTION.border)).length
    expect(answered).toBeGreaterThan(0)
    expect(chronicle.borders.size).toBeGreaterThan(0)
    expect(chronicle.borders.size).toBeLessThanOrEqual(Math.min(answered, modelBorders))
    expect(twice).toBeGreaterThan(0)
  }, 300_000)
})
