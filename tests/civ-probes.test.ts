import { describe, expect, test } from 'bun:test'
import { yearOfStep } from '../src/engine/civClock'
import { CIV, END, STAGE } from '../src/systems/civ/config'
import { civDigest } from '../src/systems/civ/digest'
import { endCiv } from '../src/systems/civ/ends'
import { buildGraph } from '../src/systems/civ/graph'
import { advanceSteps } from '../src/systems/civ/loop'
import { sendVoyagers, startReplicating } from '../src/systems/civ/probes'
import type { CivEventKind, CivWorld } from '../src/systems/civ/types'
import { claimLight, createWorld, newCiv } from '../src/systems/civ/world'
import { galaxyGraph, injectStarfaring, STEPS_PER_MIN } from './helpers/civGraph'

type Row = [CivEventKind, number, number, number, number]

const START = 45 * STEPS_PER_MIN

/* Probe marks on the maker's own lights at the moment of marking are counted in `own`. */
function watch(w: CivWorld, own = { count: 0 }): Row[] {
  const rows: Row[] = []
  w.sink = (kind, civ, year, a, b) => {
    rows.push([kind, civ, year, a, b])
    if (kind === 'probeMark' && w.lights.owner[a] === civ) {
      own.count++
    }
  }
  return rows
}

function probeRun(seed: number): { digest: string; rows: Row[]; flightMax: number; w: CivWorld; own: { count: number } } {
  const w = createWorld(seed, galaxyGraph(1), START)
  const own = { count: 0 }
  const rows = watch(w, own)
  const civs = injectStarfaring(w, [5, 400, 900, 1300, 1700], w.civYear)
  for (const civ of civs) {
    sendVoyagers(w, civ, w.civYear)
    startReplicating(w, civ, w.civYear)
  }
  let flightMax = 0
  for (let i = 0; i < 12 * STEPS_PER_MIN; i++) {
    advanceSteps(w, 1)
    for (const civ of civs) {
      flightMax = Math.max(flightMax, civ.probeFlight)
    }
  }
  return { digest: civDigest(w), rows: rows.filter((r) => r[0].startsWith('probe')), flightMax, w, own }
}

/* Two civs on lights 0 and 1, 300 units apart (far beyond reach), with a few lights near each; the maker on light 0 starfaring, the other civ settled on light 1 and its neighbours. */
function pairWorld(): { w: CivWorld; rows: Row[] } {
  const x = [0, 300, 302, 300, 298, 5, 0]
  const y = [0, 0, 0, 3, 0, 0, 6]
  const w = createWorld(3, buildGraph({ x, y, rich: x.map(() => 1) }), START)
  const rows = watch(w)
  const year = w.civYear
  const maker = newCiv(w, { home: 0, slot: 0, run: 0, ice: 0, galaxy: 0, born: year, stage: STAGE.worldwide, parent: -1 })
  const other = newCiv(w, { home: 1, slot: 0, run: 1, ice: 0, galaxy: 0, born: year, stage: STAGE.worldwide, parent: -1 })
  claimLight(w, maker, 0, year)
  for (const light of [1, 2, 3, 4]) {
    claimLight(w, other, light, year)
  }
  return { w, rows }
}

describe('civ probes (design 2.5b)', () => {
  test('the same seed gives the same probe rows and digest', () => {
    const a = probeRun(7)
    const b = probeRun(7)
    expect(a.rows.length).toBeGreaterThan(20)
    expect(b.digest).toBe(a.digest)
    expect(b.rows).toEqual(a.rows)
    expect(probeRun(8).digest).not.toBe(a.digest)
  }, 30_000)

  test('caps: marks, flights and generations per maker', () => {
    const { rows, flightMax, w, own } = probeRun(7)
    expect(own.count).toBe(0)
    expect(flightMax).toBeLessThanOrEqual(CIV.probeFlight)
    for (const civ of w.civs) {
      expect(civ.probeMarks).toBeLessThanOrEqual(CIV.probeMarks)
      expect(civ.probeFlight).toBe(0)
      const marks = rows.filter((r) => r[0] === 'probeMark' && r[1] === civ.id)
      expect(marks.length).toBeLessThanOrEqual(CIV.probeMarks + CIV.probeVoyagers)
      expect(new Set(marks.map((r) => r[3])).size).toBe(marks.length)
    }
    const launches = rows.filter((r) => r[0] === 'probeLaunch').length
    expect(launches).toBeLessThanOrEqual(w.civs.length * (CIV.probeVoyagers + CIV.probeMarks))
    const bound = CIV.probeChildren ** CIV.probeGens
    expect(w.civs.every((civ) => civ.probeMarks <= Math.min(bound * 2, CIV.probeMarks))).toBe(true)
  }, 30_000)

  test('Voyagers go once to the 3 nearest live lights, never replicate and never move an owner', () => {
    const { w, rows } = pairWorld()
    const maker = w.civs[0]
    sendVoyagers(w, maker, w.civYear)
    sendVoyagers(w, maker, w.civYear)
    advanceSteps(w, 8 * STEPS_PER_MIN)
    const launches = rows.filter((r) => r[0] === 'probeLaunch')
    expect(launches.map((r) => r[3]).sort()).toEqual([4, 5, 6])
    expect(rows.filter((r) => r[0] === 'probeMark').length).toBe(3)
    expect(rows.some((r) => r[0] === 'contact')).toBe(false)
    const plain = pairWorld().w
    advanceSteps(plain, 8 * STEPS_PER_MIN)
    expect(civDigest(w)).not.toBe(civDigest(plain))
    expect([...w.lights.owner]).toEqual([...plain.lights.owner])
    expect(w.lights.count).toBe(plain.lights.count)
  }, 30_000)

  test('a replicator at another civ light opens contact; marks fade when the maker ends', () => {
    const { w, rows } = pairWorld()
    const [maker, other] = w.civs
    maker.stage = STAGE.starfaring
    startReplicating(w, maker, w.civYear)
    advanceSteps(w, 3 * STEPS_PER_MIN)
    const contactRow = rows.find((r) => r[0] === 'contact')
    expect(contactRow).toBeDefined()
    expect([contactRow![1], contactRow![3]].sort()).toEqual([maker.id, other.id])
    const marked = rows.filter((r) => r[0] === 'probeMark').map((r) => r[3])
    expect(marked.length).toBeGreaterThan(0)
    expect(marked).not.toContain(maker.home)
    endCiv(w, maker, yearOfStep(w.step), END.self, true)
    const faded = rows.filter((r) => r[0] === 'probeFade').map((r) => r[3])
    expect(faded).toEqual(marked)
    expect(w.marks.has(maker.id)).toBe(false)
  }, 30_000)

  test('replicators stop after probeGens generations (failures and the mark and flight caps lifted)', () => {
    const table = CIV as unknown as Record<string, number>
    const saved = { probeFail: table.probeFail, probeMarks: table.probeMarks, probeFlight: table.probeFlight }
    Object.assign(table, { probeFail: 0, probeMarks: 1000, probeFlight: 1000 })
    try {
      const x = Array.from({ length: 200 }, (_, i) => i * 50)
      const w = createWorld(5, buildGraph({ x, y: x.map(() => 0), rich: x.map(() => 1) }), START)
      const rows = watch(w)
      const maker = newCiv(w, { home: 0, slot: 0, run: 0, ice: 0, galaxy: 0, born: w.civYear, stage: STAGE.starfaring, parent: -1 })
      claimLight(w, maker, 0, w.civYear)
      startReplicating(w, maker, w.civYear)
      advanceSteps(w, 12 * STEPS_PER_MIN)
      const expected = Array.from({ length: CIV.probeGens }, (_, g) => CIV.probeChildren ** (g + 1)).reduce((a, b) => a + b, 0)
      expect(rows.filter((r) => r[0] === 'probeMark').length).toBe(expected)
      expect(maker.probeFlight).toBe(0)
    } finally {
      Object.assign(table, saved)
    }
  }, 30_000)

  test('probes in flight when the maker ends land without marking', () => {
    const { w, rows } = pairWorld()
    const maker = w.civs[0]
    maker.stage = STAGE.starfaring
    startReplicating(w, maker, w.civYear)
    const inFlight = maker.probeFlight
    expect(inFlight).toBeGreaterThan(0)
    endCiv(w, maker, w.civYear, END.self, true)
    advanceSteps(w, 3 * STEPS_PER_MIN)
    expect(maker.probeFlight).toBe(0)
    expect(rows.filter((r) => r[0] === 'probeMark').length).toBe(0)
  }, 30_000)
})
