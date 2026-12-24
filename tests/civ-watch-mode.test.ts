import { describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { CivTimeline } from '../src/app/civTimeline'
import { rateOfStop, riseEndOf, STOP, stopAtMost, TheirPace } from '../src/app/theirPace'
import { heirIdsOf, stripViewOf } from '../src/app/watchStripView'
import { yearOfStep } from '../src/engine/civClock'
import type { SimEvent } from '../src/engine/events'
import { CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { Kind } from '../src/sim/bodies'
import { yearsPerSecondOf } from '../src/speedLadder'
import { STAGE, TP } from '../src/systems/civ/config'
import { advance } from '../src/systems/civ/loop'
import { PATTERN } from '../src/systems/civ/patterns'
import { createWorld } from '../src/systems/civ/world'
import { escapeStep } from '../src/ui/actions'
import type { FrameData } from '../src/worker/protocol'
import { foundingPlan, galaxyGraph, queuePlan, STEPS_PER_MIN } from './helpers/civGraph'
import { lightTable } from './helpers/civLights'

const shieldName = (civ: number, ended: boolean, large = false): string => `${civ}${ended ? ' gone' : ''}${large ? ' large' : ''}`

const SEED = 2

function civRow(o: { id: number; host?: number; stage?: number; lights?: number; born?: number; stageYear?: number; parent?: number; tpMask?: number; pattern?: number; patternStart?: number }): number[] {
  const row = new Array<number>(CIV_ROW_COLUMNS).fill(0)
  row[0] = o.id
  row[1] = o.parent ?? -1
  row[2] = o.host ?? 10
  row[3] = 2
  row[4] = -1
  row[6] = o.stage ?? STAGE.starfaring
  row[7] = o.stageYear ?? 0
  row[8] = o.born ?? 0
  row[9] = o.lights ?? 1
  row[11] = o.tpMask ?? 0
  row[13] = o.pattern ?? -1
  row[14] = o.patternStart ?? 0
  row[19] = o.host ?? 10
  row[20] = 2
  row[21] = -1
  row[22] = -1
  row[23] = -1
  return row
}

function frameOf(rows: number[][], worldYear: number, lights: number[][] = []): FrameData {
  const ids = [10, 11, 12]
  return {
    count: ids.length,
    id: Int32Array.from(ids),
    sysId: Int32Array.from(ids),
    kind: Uint8Array.from(ids.map(() => Kind.Star)),
    x: Float64Array.from(ids.map((_, i) => i * 3)),
    y: Float64Array.from(ids.map(() => 0)),
    time: 5000,
    epochTime: 4000,
    worldYear,
    civRows: Float64Array.from(rows.flat()),
    civEpitaphs: new Float64Array(0),
    civAsks: new Float64Array(0),
    civLights: lightTable(lights),
    civShips: new Float64Array(0),
  } as unknown as FrameData
}

function lightRow(sys: number, civ: number): number[] {
  const row = new Array<number>(CIV_LIGHT_COLUMNS).fill(-1)
  row[0] = sys
  row[1] = sys
  row[2] = civ
  row[3] = 1
  row[5] = 0
  row[6] = 0
  return row
}

const ev = (e: unknown): SimEvent => e as SimEvent

describe('their pace', () => {
  test('the page predicts the end of the rise exactly as the model schedules it', () => {
    const g = galaxyGraph(SEED)
    const w = createWorld(SEED, g, 33 * STEPS_PER_MIN - 5)
    const found = new Map<number, number>()
    let checked = 0
    w.sink = (kind, civ, year, a) => {
      if (kind === 'found') {
        found.set(civ, year)
      } else if (kind === 'stage' && a === STAGE.settled && found.has(civ)) {
        const born = found.get(civ) as number
        found.delete(civ)
        expect(riseEndOf(SEED, { id: civ, parent: -1, stage: STAGE.rising, stageYear: born, born, ice: false })).toBe(year)
        checked++
      }
    }
    queuePlan(w, foundingPlan(SEED, g, 40), yearOfStep)
    advance(w, yearOfStep(75 * STEPS_PER_MIN))
    expect(checked).toBeGreaterThan(10)
  })

  test('home stages take the world lab stops; the rise gears down a decade at a time before farming', () => {
    const pace = new TheirPace(SEED)
    const civ = { id: 3, parent: -1, stage: STAGE.rising, stageYear: 1_000_000, born: 1_000_000, ice: false }
    const end = riseEndOf(SEED, civ) as number
    const first = pace.choose(civ, civ.born, 0)
    expect(first).toBeLessThanOrEqual(STOP.x1)
    expect(first).toBeGreaterThanOrEqual(STOP.yr100)
    const seen: number[] = []
    for (let left = end - civ.born; left > 0; left = Math.floor(left * 0.8)) {
      seen.push(pace.choose(civ, end - left, 1))
    }
    for (let k = 1; k < seen.length; k++) {
      expect(seen[k]).toBeLessThanOrEqual(seen[k - 1])
    }
    expect(seen[seen.length - 1]).toBe(STOP.yr100)
    expect(yearsPerSecondOf(rateOfStop(pace.choose(civ, end - 40_000, 2)))).toBeLessThanOrEqual(100_000)
    expect(pace.choose({ ...civ, stage: STAGE.settled, stageYear: end }, end + 10, 3)).toBe(STOP.yr100)
    expect(pace.choose({ ...civ, stage: STAGE.worldwide, stageYear: end + 9000 }, end + 9010, 4)).toBe(STOP.yr10)
    expect(pace.choose({ ...civ, stage: STAGE.spacefaring, stageYear: end + 9200 }, end + 9210, 5)).toBe(STOP.yr100)
    expect(pace.choose({ ...civ, id: 4, stage: STAGE.spacefaring, stageYear: end + 9200, ice: true }, end + 9210, 6)).toBe(STOP.kyr1)
    expect(stopAtMost(10)).toBe(STOP.yr10)
  })

  test('among the stars the stop moves only past the dwell, down when busy and up when quiet, within 1x to 8x', () => {
    const pace = new TheirPace(SEED)
    const civ = { id: 5, parent: -1, stage: STAGE.starfaring, stageYear: 0, born: 0, ice: false }
    expect(pace.choose(civ, 0, 0)).toBe(STOP.x4)
    for (let t = 0; t < 7000; t += 100) {
      pace.noteShown(t)
    }
    expect(pace.choose(civ, 0, 7000)).toBe(STOP.x4)
    for (let t = 7000; t < 9000; t += 100) {
      pace.noteShown(t)
    }
    expect(pace.choose(civ, 0, 9000)).toBe(STOP.x4 - 1)
    let stop = 0
    for (let t = 9000; t < 120_000; t += 1000) {
      stop = pace.choose(civ, 0, t)
    }
    expect(stop).toBe(STOP.x8)
  })
})

describe('the civ timeline and the strip', () => {
  test('events become entries in their stage; stars won and lost are a count series, not entries', () => {
    const book = new CivBook()
    const timeline = new CivTimeline(SEED)
    book.read(frameOf([], 100))
    timeline.observe(book)
    timeline.noteEvent(ev({ type: 'civFounded', civ: 1, year: 100, parent: -1, sysId: 10, slot: 2 }))
    timeline.noteEvent(ev({ type: 'civStage', civ: 1, year: 7_000_100, stage: STAGE.settled }))
    timeline.noteEvent(ev({ type: 'civPattern', civ: 1, year: 7_001_000, pattern: PATTERN.war, phase: 'start' }))
    timeline.noteEvent(ev({ type: 'civPattern', civ: 1, year: 7_001_020, pattern: PATTERN.war, phase: 'end' }))
    timeline.noteEvent(ev({ type: 'civStage', civ: 1, year: 7_010_000, stage: STAGE.worldwide }))
    timeline.noteEvent(ev({ type: 'civTurn', civ: 1, year: 7_010_100, tp: TP.filter, option: -1 }))
    timeline.noteEvent(ev({ type: 'civTurn', civ: 1, year: 7_010_160, tp: TP.filter, option: 0 }))
    timeline.noteEvent(ev({ type: 'civStage', civ: 1, year: 7_010_300, stage: STAGE.starfaring }))
    const rowsAt = (lights: number): number[][] => [civRow({ id: 1, stage: STAGE.starfaring, stageYear: 7_010_300, born: 100, lights })]
    book.read(frameOf(rowsAt(1), 7_020_000, [lightRow(10, 1)]))
    timeline.observe(book)
    book.read(frameOf(rowsAt(2), 7_030_000, [lightRow(10, 1), lightRow(11, 1)]))
    timeline.observe(book)
    book.read(frameOf(rowsAt(3), 7_040_000, [lightRow(10, 1), lightRow(11, 1), lightRow(12, 1)]))
    timeline.observe(book)
    const entries = timeline.entriesOf(1)
    expect(entries.map((e) => e.kind)).toEqual(['found', 'stage', 'patternStart', 'patternEnd', 'stage', 'tpOpen', 'tpDecide', 'stage'])
    expect(entries[2].stage).toBe(STAGE.settled)
    expect(entries[6].tip).toBe('Held back')
    expect(timeline.starsOf(1).map((p) => [p.stars, p.stage])).toEqual([[1, STAGE.starfaring], [2, STAGE.starfaring], [3, STAGE.starfaring]])
    for (const e of entries) {
      expect(e.tip.split(' ').length).toBeLessThanOrEqual(4)
    }
    const view = stripViewOf({ seed: SEED, book, timeline, hueOf: () => '#9fe0e6', emblemOf: shieldName }, 1, 7_040_000)
    expect(view?.count).toEqual({ stars: 3, delta: 1, at: timeline.starsOf(1)[2].seq })
    expect(view?.marks.some((m) => ['settle', 'lose', 'probe'].includes(m.kind))).toBe(false)
    expect(view?.segments.map((s) => s.state)).toEqual(['on', 'on', 'on', 'on', 'now'])
    for (const m of view?.marks ?? []) {
      expect(m.left).toBeGreaterThanOrEqual(0)
      expect(m.left).toBeLessThanOrEqual(1)
    }
    const lefts = (view?.marks ?? []).map((m) => m.left)
    expect([...lefts].sort((a, b) => a - b)).toEqual(lefts)
  })

  test('a civ first seen in a row (after a reload) gets its birth, its stage, its turning points without a year and its pattern', () => {
    const book = new CivBook()
    const timeline = new CivTimeline(SEED)
    book.read(frameOf([civRow({ id: 7, stage: STAGE.starfaring, stageYear: 9e6, born: 1e6, lights: 3, tpMask: (1 << TP.filter) | (1 << TP.leap), pattern: PATTERN.golden, patternStart: 2e7 })], 3e7))
    timeline.observe(book)
    const entries = timeline.entriesOf(7)
    expect(entries.every((e) => !e.heard)).toBe(true)
    expect(entries.map((e) => e.kind)).toEqual(['found', 'stage', 'tpDecide', 'tpDecide', 'patternStart'])
    expect(entries.filter((e) => e.kind === 'tpDecide').every((e) => Number.isNaN(e.year))).toBe(true)
    expect(timeline.stagesOf(7).get(STAGE.starfaring)).toBe(9e6)
  })

  test('past a hundred stars a flood of stars won and lost never pushes a rare beat out; the count series stays bounded', () => {
    const book = new CivBook()
    const timeline = new CivTimeline(SEED)
    const row = (lights: number): number[][] => [civRow({ id: 3, stage: STAGE.starfaring, stageYear: 5e6, born: 1e6, lights })]
    book.read(frameOf(row(100), 1e7))
    timeline.observe(book)
    timeline.noteEvent(ev({ type: 'civContact', civ: 3, year: 1.1e7, other: 4 }))
    timeline.noteEvent(ev({ type: 'civTurn', civ: 3, year: 1.1e7 + 1, tp: TP.contact, option: -1 }))
    for (let k = 1; k <= 600; k++) {
      book.read(frameOf(row(100 + (k % 7) + Math.floor(k / 10)), 1.2e7 + k * 1000))
      timeline.observe(book)
    }
    timeline.noteEvent(ev({ type: 'civSplit', civ: 3, year: 1.9e7, child: 5 }))
    const kinds = timeline.entriesOf(3).map((e) => e.kind)
    expect(kinds).toContain('contact')
    expect(kinds).toContain('tpOpen')
    expect(kinds).toContain('split')
    expect(timeline.entriesOf(3).length).toBeLessThan(12)
    const stars = timeline.starsOf(3)
    expect(stars.length).toBeLessThanOrEqual(240)
    expect(stars[stars.length - 1].stars).toBe(100 + (600 % 7) + 60)
    const view = stripViewOf({ seed: SEED, book, timeline, hueOf: () => '#9fe0e6', emblemOf: shieldName }, 3, 1.9e7)
    const area = view?.area
    expect(area).not.toBeNull()
    expect(area?.xs.length).toBe((area?.ys.length ?? 0))
    for (let k = 1; k < (area?.xs.length ?? 0); k++) {
      expect(area!.xs[k]).toBeGreaterThanOrEqual(area!.xs[k - 1])
    }
    expect(area!.xs[area!.xs.length - 1]).toBeCloseTo(view!.now, 6)
    expect(Math.max(...area!.ys)).toBe(1)
    expect(view?.marks.every((m) => m.rare || m.kind.startsWith('pattern'))).toBe(true)
  })

  test('a civ that shatters names its heirs, biggest first: the breakaways founded as it ended, not the ones it lost before', () => {
    const book = new CivBook()
    const rows = [civRow({ id: 11, parent: 6, lights: 40, born: 5e8 }), civRow({ id: 12, parent: 6, lights: 70, born: 5e8 }), civRow({ id: 13, parent: 6, lights: 12, born: 3e8 }), civRow({ id: 14, lights: 90, born: 1e8 })]
    const frame = frameOf(rows, 5e8 + 10)
    ;(frame as unknown as { civEpitaphs: Float64Array }).civEpitaphs = Float64Array.from([6, 10, 1e8, 5e8, 2, 140, -1, 1, 0, 1, -1, 0, -1])
    book.read(frame)
    expect(heirIdsOf(book, 6)).toEqual([12, 11])
    expect(heirIdsOf(book, 14)).toEqual([])
    const timeline = new CivTimeline(SEED)
    timeline.observe(book)
    const view = stripViewOf({ seed: SEED, book, timeline, hueOf: () => '#9fe0e6', emblemOf: shieldName, from: -1 }, 6, 5e8 + 10)
    expect(view?.ended).toBe(true)
    expect(view?.heirs.map((h) => h.civ)).toEqual([12, 11])
    expect(view?.heirs[0].tip).toContain('70 stars')
    expect(view?.count).toBeNull()
    const next = stripViewOf({ seed: SEED, book, timeline, hueOf: () => '#9fe0e6', emblemOf: shieldName, from: 6 }, 12, 5e8 + 10)
    expect(next?.from?.civ).toBe(6)
    expect(next?.heirs).toEqual([])
  })
})

describe('Esc while watching', () => {
  test('stops watching after the panels and before stepping out', () => {
    expect(escapeStep({ helpOpen: false, logOpen: false, following: true, watching: true, closeUp: true })).toBe('stopWatching')
    expect(escapeStep({ helpOpen: false, logOpen: false, following: true, watching: true, previewOpen: true, ended: true, closeUp: true, asking: true })).toBe('stay')
    expect(escapeStep({ helpOpen: false, logOpen: false, galaxiesOpen: true, following: true, asking: true })).toBe('closeGalaxies')
    expect(escapeStep({ helpOpen: true, logOpen: false, following: true, watching: true })).toBe('closeHelp')
    expect(escapeStep({ helpOpen: false, logOpen: false, following: true, watching: false, closeUp: true })).toBe('leaveCloseUp')
  })
})
