import { describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { galaxyShares } from '../src/app/civShare'
import { civNoteOf, civPlaceOf, civTabView, galaxyCivLine, SAVE_TO_WATCH, type CivCardDeps } from '../src/app/civCard'
import { CivChronicle } from '../src/app/civChronicle'
import { CivFirsts, timeOfYear } from '../src/app/civFirsts'
import { ASK_HINT_KEY, CivWatch } from '../src/app/civWatch'
import { PaceControl } from '../src/app/paceControl'
import type { Command } from '../src/engine/commands'
import type { SimEvent } from '../src/engine/events'
import { CIV_ASK_COLUMNS, CIV_EPITAPH_COLUMNS, CIV_FLAG, CIV_MARK, CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { civName, civTitle } from '../src/names/civNames'
import type { SavedRef } from '../src/save/format'
import { Kind } from '../src/sim/bodies'
import { BRINK_CAUSE, CIV, END, LIGHT_FLAG, OPTION, STAGE, TP } from '../src/systems/civ/config'
import { PATTERN } from '../src/systems/civ/patterns'
import { optionWeights } from '../src/systems/civ/turns'
import type { Civ, CivWorld } from '../src/systems/civ/types'
import { askOptions } from '../src/ui/civAsks'
import { oddsWords, yearsLeftText } from '../src/ui/civText'
import type { FeedDraft, PinKey } from '../src/ui/feedTypes'
import type { Message } from '../src/ui/messages'
import type { FrameData } from '../src/worker/protocol'
import { lightTable } from './helpers/civLights'

const SEED = 2

function civRow(o: { id: number; host: number; slot?: number; stage?: number; lights?: number; flags?: number; pattern?: number; tpMask?: number; born?: number; stageYear?: number; parent?: number }): number[] {
  const row = new Array<number>(CIV_ROW_COLUMNS).fill(0)
  row[0] = o.id
  row[1] = o.parent ?? -1
  row[2] = o.host
  row[3] = o.slot ?? 2
  row[4] = -1
  row[6] = o.stage ?? STAGE.starfaring
  row[7] = o.stageYear ?? 0
  row[8] = o.born ?? 0
  row[9] = o.lights ?? 1
  row[11] = o.tpMask ?? 0
  row[12] = o.flags ?? 0
  row[13] = o.pattern ?? -1
  return row
}

interface FrameParts {
  rows?: number[][]
  asks?: number[][]
  lights?: number[][]
  epitaphs?: number[][]
  worldYear?: number
  stars?: { id: number; sys: number; mask?: number }[]
}

function frameOf(p: FrameParts): FrameData {
  const stars = p.stars ?? [{ id: 10, sys: 10 }, { id: 11, sys: 11 }]
  return {
    count: stars.length,
    id: Int32Array.from(stars.map((s) => s.id)),
    sysId: Int32Array.from(stars.map((s) => s.sys)),
    kind: Uint8Array.from(stars.map(() => Kind.Star)),
    sysMask: Uint32Array.from(stars.map((s) => s.mask ?? 1)),
    x: Float64Array.from(stars.map((_, i) => i * 3)),
    y: Float64Array.from(stars.map(() => 0)),
    time: 5000,
    epochTime: 4000,
    worldYear: p.worldYear ?? 1e10,
    civRows: Float64Array.from((p.rows ?? []).flat()),
    civEpitaphs: Float64Array.from((p.epitaphs ?? []).flat()),
    civAsks: Float64Array.from((p.asks ?? []).flat()),
    civLights: lightTable(p.lights ?? []),
    civShips: new Float64Array(0),
  } as unknown as FrameData
}

function memoryStorage(): { get(key: string): string | null; set(key: string, value: string): void; map: Map<string, string> } {
  const map = new Map<string, string>()
  return { map, get: (key) => map.get(key) ?? null, set: (key, value) => { map.set(key, value) } }
}

interface Rig {
  watch: CivWatch
  book: CivBook
  commands: Command[]
  toasts: Message[][]
  hints: string[]
  rows: FeedDraft[]
  saved: SavedRef[]
  setFrame(frame: FrameData): void
}

function rig(): Rig {
  const book = new CivBook()
  const commands: Command[] = []
  const toasts: Message[][] = []
  const hints: string[] = []
  const rows: FeedDraft[] = []
  const saved: SavedRef[] = []
  let latest: FrameData | null = null
  const watch = new CivWatch({
    seed: SEED,
    book,
    client: { get latest() { return latest }, command: (c) => { commands.push(c) } },
    saved: { get rows() { return saved } },
    systemOf: (id) => id + 1000,
    log: { push: (draft) => { rows.push(draft) } },
    toasts: { push: (m) => { toasts.push([...m]) }, hint: (t) => { hints.push(t) } },
    storage: memoryStorage(),
    autopilot: () => false,
    visible: () => true,
  })
  return { watch, book, commands, toasts, hints, rows, saved, setFrame: (frame) => { latest = frame; book.read(frame) } }
}

function civOf(o: Partial<Civ>): Civ {
  return { tpCause: [-1, -1, -1, -1, -1, -1], caution: 0.4, drive: 0.7, ice: 0, lights: 4, ...o } as Civ
}

describe('civ names and words', () => {
  test('a civ name is fixed by the seed and the civ id', () => {
    expect(civName(SEED, 3)).toBe(civName(SEED, 3))
    expect(civName(SEED, 3)).not.toBe(civName(SEED, 4))
    expect(civTitle(SEED, 3)).toBe(`The ${civName(SEED, 3)}`)
  })

  test('odds read as plain fractions', () => {
    expect(oddsWords(CIV.fallRestraint)).toBe('1 in 12')
    expect(oddsWords(CIV.fallRace)).toBe('1 in 4')
    expect(oddsWords(0.5)).toBe('even odds')
    expect(oddsWords(0.65)).toBe('2 in 3')
  })

  test('the deadline counts whole years down to zero', () => {
    expect(yearsLeftText(160, 118)).toBe('42 years left')
    expect(yearsLeftText(160, 159.5)).toBe('1 year left')
    expect(yearsLeftText(160, 170)).toBe('0 years left')
  })
})

describe('ask options follow the model', () => {
  const cases: { tp: number; cause: number; other?: number }[] = [
    { tp: TP.filter, cause: -1 },
    { tp: TP.leap, cause: -1 },
    { tp: TP.contact, cause: 1, other: 4 },
    { tp: TP.contact, cause: 1, other: 40 },
    { tp: TP.crisis, cause: -1 },
    { tp: TP.shortage, cause: -1 },
    { tp: TP.brink, cause: BRINK_CAUSE.dusk },
    { tp: TP.brink, cause: BRINK_CAUSE.collapse },
    { tp: TP.brink, cause: BRINK_CAUSE.few },
    { tp: TP.brink, cause: BRINK_CAUSE.home },
  ]
  for (const c of cases) {
    test(`tp ${c.tp} cause ${c.cause} other ${c.other ?? '-'}`, () => {
      const civ = civOf({ id: 0, lights: 4, tpCause: [-1, -1, c.tp === TP.contact ? 1 : -1, -1, -1, c.tp === TP.brink ? c.cause : -1] })
      const other = civOf({ id: 1, lights: c.other ?? 1, stage: STAGE.starfaring })
      const w = { civs: [civ, other] } as unknown as CivWorld
      const weights = optionWeights(w, civ, c.tp)
      const options = askOptions({ tp: c.tp, cause: c.cause, stage: STAGE.starfaring, lights: 4, otherName: 'The orin', otherWord: 'the Orin', otherLights: c.other ?? 1 })
      const allowed = weights.map((weight, option) => (weight > 0 ? option : -1)).filter((option) => option >= 0)
      expect(options.map((o) => o.option)).toEqual(allowed)
      if (c.tp !== TP.filter && c.tp !== TP.leap) {
        const total = allowed.reduce((sum, option) => sum + weights[option], 0)
        expect(options.map((o) => o.alone)).toEqual(allowed.map((option) => oddsWords(weights[option] / total)))
      } else {
        expect(options.every((o) => o.alone === undefined)).toBe(true)
      }
    })
  }

  test('a brink answer carries the model index, not its place in the list', () => {
    const options = askOptions({ tp: TP.brink, cause: BRINK_CAUSE.home, stage: STAGE.inward, lights: 1, otherName: '', otherWord: '', otherLights: -1 })
    expect(options.map((o) => o.option)).toEqual([OPTION.fall, OPTION.brinkFlee])
  })
})

describe('CivWatch', () => {
  test('saving and unsaving a planet sends civWatch on and off, once each', () => {
    const r = rig()
    r.setFrame(frameOf({}))
    r.saved.push({ kind: 'planet', id: 10, planet: 2 }, { kind: 'star', id: 11 }, { kind: 'moon', id: 10, planet: 1, moon: 0 })
    r.watch.observe(frameOf({}), 0)
    expect(r.commands).toEqual([{ type: 'civWatch', sysId: 1010, slot: 2, on: true }])
    r.watch.observe(frameOf({}), 100)
    r.watch.observe(frameOf({}), 1000)
    expect(r.commands.length).toBe(1)
    r.saved.length = 0
    r.watch.observe(frameOf({}), 2000)
    expect(r.commands[1]).toEqual({ type: 'civWatch', sysId: 1010, slot: 2, on: false })
  })

  test('asks are listed oldest first and an answer goes out as civChoice', () => {
    const r = rig()
    const frame = frameOf({ rows: [civRow({ id: 1, host: 10, flags: CIV_FLAG.watched }), civRow({ id: 2, host: 11, flags: CIV_FLAG.watched })], asks: [[2, TP.leap, -1, 500, 560], [1, TP.filter, -1, 400, 460]], worldYear: 520 })
    r.setFrame(frame)
    r.watch.observe(frame, 0)
    expect(r.watch.asks.map((a) => a.civ)).toEqual([1, 2])
    expect(r.watch.focusLine(420)).toBe(`Choice · ${civName(SEED, 1)} · 40 yr`)
    r.watch.choose(r.watch.asks[0], OPTION.race)
    expect(r.commands.at(-1)).toEqual({ type: 'civChoice', civ: 1, tp: TP.filter, option: OPTION.race })
    expect(r.watch.sentOf(r.watch.asks[0], 520)).toBe(OPTION.race)
    expect(r.watch.sentOf(r.watch.asks[0], 530)).toBeNull()
  })

  test('toast policy: an ask, a turning point decided alone and an ending; the player\'s own answer only in the Story', () => {
    const r = rig()
    const frame = frameOf({ rows: [civRow({ id: 1, host: 10, flags: CIV_FLAG.watched }), civRow({ id: 2, host: 11 })], asks: [[1, TP.filter, -1, 400, 460]], worldYear: 420 })
    r.setFrame(frame)
    r.watch.observe(frame, 0)
    const quiet: SimEvent[] = [
      { type: 'civFounded', civ: 3, year: 1, parent: -1, sysId: 10, slot: 1 },
      { type: 'civPattern', civ: 1, year: 1, pattern: PATTERN.boom, phase: 'start' },
      { type: 'civSplit', civ: 1, year: 1, child: 4 },
      { type: 'civStage', civ: 1, year: 1, stage: STAGE.starfaring },
      { type: 'civContact', civ: 1, year: 1, other: 2 },
      { type: 'civTurn', civ: 2, year: 1, tp: TP.leap, option: OPTION.go },
      { type: 'civEnded', civ: 2, year: 1, cause: END.faded },
    ] as SimEvent[]
    for (const event of quiet) {
      r.watch.noteEvent(event)
    }
    expect(r.toasts).toEqual([])
    expect(r.rows).toEqual([])
    r.watch.noteEvent({ type: 'civAsk', civ: 1, year: 400, tp: TP.filter, deadline: 460 } as SimEvent)
    r.watch.noteEvent({ type: 'civAsk', civ: 1, year: 400, tp: TP.filter, deadline: 460 } as SimEvent)
    expect(r.toasts.length).toBe(1)
    expect(r.hints).toEqual([])
    expect(r.watch.firstAsk).toBe(true)
    r.watch.choose(r.watch.asks[0], OPTION.restraint)
    expect(r.watch.firstAsk).toBe(false)
    r.watch.noteEvent({ type: 'civTurn', civ: 1, year: 421, tp: TP.filter, option: OPTION.restraint } as SimEvent)
    expect(r.toasts.length).toBe(1)
    expect(r.rows.at(-1)?.text).toBe(`The ${civName(SEED, 1)} held back`)
    r.watch.noteEvent({ type: 'civTurn', civ: 1, year: 900, tp: TP.leap, option: OPTION.go } as SimEvent)
    expect(r.toasts.length).toBe(2)
    expect(r.toasts[1][0].text).toBe(`The ${civName(SEED, 1)} decided alone · they left for the stars`)
    r.watch.noteEvent({ type: 'civEnded', civ: 1, year: 9e9, cause: END.faded } as SimEvent)
    expect(r.toasts.length).toBe(3)
    expect(r.rows.length).toBe(3)
  })

  test('the first-time hint in the panel is not shown again once stored', () => {
    const storage = memoryStorage()
    storage.set(ASK_HINT_KEY, 'shown')
    const hints: string[] = []
    const watch = new CivWatch({ seed: SEED, book: new CivBook(), client: { latest: frameOf({}), command: () => {} }, saved: { rows: [] }, systemOf: (id) => id, log: { push: () => {} }, toasts: { push: () => {}, hint: (t) => { hints.push(t) } }, storage, autopilot: () => false, visible: () => true })
    watch.noteEvent({ type: 'civAsk', civ: 1, year: 1, tp: TP.filter, deadline: 61 } as SimEvent)
    expect(hints).toEqual([])
    expect(watch.firstAsk).toBe(false)
  })

  test('the player flag goes to the worker through PaceControl and drops under an autopilot', () => {
    const sent: [number, boolean][] = []
    const pace = new PaceControl({ client: { setSpeed: () => {}, setPace: (scale, player) => { sent.push([scale, player === true]) } }, speed: { speed: 1 }, hold: () => null })
    let tour = false
    const watch = new CivWatch({ seed: SEED, book: new CivBook(), client: { latest: null, command: () => {} }, saved: { rows: [] }, systemOf: (id) => id, log: { push: () => {} }, toasts: { push: () => {}, hint: () => {} }, storage: memoryStorage(), autopilot: () => tour, visible: () => true })
    pace.attachPlayer(() => watch.player())
    pace.step(true)
    expect(sent.at(-1)).toEqual([1, true])
    tour = true
    pace.step(true)
    expect(sent.at(-1)).toEqual([1, false])
  })
})

describe('civ firsts', () => {
  function firstsRig(): { firsts: CivFirsts; book: CivBook; pins: PinKey[]; toasts: Message[][]; galaxies: { uid: number; name: string; stars: number; members: Set<number>; cx: number; cy: number }[] } {
    const book = new CivBook()
    const pins: PinKey[] = []
    const toasts: Message[][] = []
    const galaxies = [{ uid: 7, name: 'Vela', stars: 100, members: new Set([10, 11, 12]), cx: 0, cy: 0 }]
    const firsts = new CivFirsts({ seed: SEED, book, log: { hasPinned: (pin) => pins.includes(pin), push: (draft) => { if (draft.pin !== undefined) pins.push(draft.pin) } }, toasts: { push: (m) => { toasts.push([...m]) } }, galaxies: () => galaxies, whereOf: () => null })
    return { firsts, book, pins, toasts, galaxies }
  }

  test('a first read waits for the map hues, and its rows keep them', () => {
    const book = new CivBook()
    const looks: unknown[] = []
    const pins: PinKey[] = []
    let hue = -1
    const firsts = new CivFirsts({ seed: SEED, book, log: { hasPinned: (pin) => pins.includes(pin), push: (draft) => { if (draft.pin !== undefined) pins.push(draft.pin); looks.push(draft.look) } }, toasts: { push: () => {} }, galaxies: () => [], hueOf: () => hue, whereOf: () => null })
    const frame = frameOf({ rows: [civRow({ id: 1, host: 10, stage: STAGE.starfaring, stageYear: 100, tpMask: 1 << TP.contact })] })
    book.read(frame)
    expect(book.civs.size).toBeGreaterThan(0)
    firsts.observe(frame, 0)
    expect(looks).toEqual([])
    hue = 3
    firsts.observe(frame, 16)
    expect(looks.length).toBe(2)
    for (const look of looks) {
      expect(look).toMatchObject({ hue: 3 })
    }
  })

  test('a first that comes while the hues are awaited is told after them, with its toast; what the save already held stays quiet', () => {
    const book = new CivBook()
    const rows: { pin: PinKey | undefined; hue: number | undefined; time: number }[] = []
    const toasts: string[] = []
    let hue = -1
    const firsts = new CivFirsts({ seed: SEED, book, log: { hasPinned: (pin) => rows.some((row) => row.pin === pin), push: (draft) => { rows.push({ pin: draft.pin, hue: draft.look?.hue, time: draft.time }) } }, toasts: { push: (m) => { toasts.push(...m.map((message) => message.key)) } }, galaxies: () => [], hueOf: () => hue, whereOf: () => null })
    const frame = frameOf({ rows: [civRow({ id: 1, host: 10, stage: STAGE.starfaring, stageYear: 100 })] })
    book.read(frame)
    firsts.observe(frame, 0)
    firsts.noteEvent({ type: 'civStage', civ: 2, year: 5, stage: STAGE.starfaring } as SimEvent, frame)
    firsts.noteEvent({ type: 'civContact', civ: 1, year: 6, other: 2 } as SimEvent, frame)
    expect(rows).toEqual([])
    const contactAt = timeOfYear(frame, 6)
    hue = 3
    firsts.observe({ ...frame, time: frame.time + 50 }, 16)
    expect(rows.map((row) => row.pin)).toEqual(['firstStarfarers', 'firstContact'])
    expect(rows.every((row) => row.hue === 3)).toBe(true)
    expect(rows[1].time).toBe(contactAt)
    expect(toasts).toEqual(['firstContact'])
  })

  test('each first is told once, with one toast', () => {
    const r = firstsRig()
    const frame = frameOf({})
    r.book.read(frame)
    r.firsts.observe(frame, 0)
    for (let k = 0; k < 2; k++) {
      r.firsts.noteEvent({ type: 'civStage', civ: 1, year: 5, stage: STAGE.starfaring } as SimEvent, frame)
      r.firsts.noteEvent({ type: 'civContact', civ: 1, year: 6, other: 2 } as SimEvent, frame)
      r.firsts.noteEvent({ type: 'civEnded', civ: 2, year: 7, cause: END.self } as SimEvent, frame)
    }
    r.firsts.noteEvent({ type: 'civStage', civ: 1, year: 5, stage: STAGE.worldwide } as SimEvent, frame)
    expect(r.pins).toEqual(['firstStarfarers', 'firstContact', 'firstCivLost'])
    expect(r.toasts.length).toBe(3)
  })

  test('a resumed save pins what already happened, quietly', () => {
    const r = firstsRig()
    const frame = frameOf({ rows: [civRow({ id: 1, host: 10, stage: STAGE.starfaring, stageYear: 100, tpMask: 1 << TP.contact })], epitaphs: [[4, 10, 0, 50, END.faded, 3, -1, 1, 0, 1, -1, 0]] })
    r.book.read(frame)
    r.firsts.observe(frame, 0)
    expect(r.pins.sort()).toEqual(['firstCivLost', 'firstContact', 'firstStarfarers'])
    expect(r.toasts).toEqual([])
    expect(CIV_EPITAPH_COLUMNS).toBe(12)
  })

  test('a galaxy is united when one civ holds more than half of its open lights', () => {
    const r = firstsRig()
    const stars = [{ id: 10, sys: 10 }, { id: 11, sys: 11 }, { id: 12, sys: 12 }, { id: 13, sys: 13, mask: 0 }]
    const one = frameOf({ stars, rows: [civRow({ id: 1, host: 10, lights: 1, stage: STAGE.spacefaring })], lights: [[10, 10, 1, 1, 10, 0, 0, -1, -1, -1, -1, -1]] })
    r.book.read(one)
    r.firsts.observe(one, 0)
    expect(r.pins).toEqual([])
    const two = frameOf({ stars, rows: [civRow({ id: 1, host: 10, lights: 2, stage: STAGE.spacefaring })], lights: [[10, 10, 1, 1, 10, 0, 0, -1, -1, -1, -1, -1], [11, 11, 1, 1, 10, 0, 0, -1, -1, -1, -1, -1]] })
    r.book.read(two)
    r.firsts.observe(two, 5000)
    expect(r.pins).toEqual(['galaxyUnited'])
    expect(r.toasts.length).toBe(1)
  })
})

describe('civ card facts', () => {
  const deps = (book: CivBook, chronicle = new CivChronicle()): CivCardDeps => ({
    seed: SEED,
    book,
    chronicle,
    worldYear: 2e9,
    statusOf: (_civ, info) => (info === undefined ? 'ended' : info.pattern === PATTERN.boom ? 'boom' : 'none'),
    historyOf: () => ({ values: [1, 2, 3], peak: 3, rev: 1 }),
    hueOf: () => '#6aa8ff',
    emblemOf: (civ, ended, large = false) => `${civ}${ended ? ' gone' : ''}${large ? ' large' : ''}`,
    stageIconOf: () => 'stars',
  })

  test('a homeworld is its civ\'s seat; the tab lights the stages it passed and names its state', () => {
    const book = new CivBook()
    book.read(frameOf({ rows: [civRow({ id: 1, host: 10, slot: 2, lights: 34, pattern: PATTERN.boom, tpMask: (1 << TP.filter) | (1 << TP.leap), born: 8e8, stageYear: 1.5e9 })] }))
    const place = civPlaceOf(book, 10, 10, 2)
    expect(place).toEqual({ civ: 1, role: 'home', share: 1 })
    const view = civTabView(deps(book), place!)
    expect(view.name).toBe(`The ${civName(SEED, 1)}`)
    expect(view.ladder.map((s) => s.state)).toEqual(['on', 'on', 'on', 'on', 'now'])
    expect(view.badge?.text).toBe('Boom')
    expect(view.holds[0].text).toBe('34')
    expect(view.lines[1]).toBe('A civilisation for 1.2 billion years')
    expect(view.turns.map((t) => t.text)).toEqual(['Among the stars', 'Boom began', 'The leap', 'The filter'])
  })

  test('a turning point heard this session carries its year and answer; a contact names the civ whose meeting opened it, a year before it opened', () => {
    const book = new CivBook()
    book.read(frameOf({ rows: [civRow({ id: 1, host: 10, slot: 2, tpMask: (1 << TP.leap) | (1 << TP.contact), stageYear: 1e9 }), civRow({ id: 2, host: 11, slot: 1 }), civRow({ id: 3, host: 12, slot: 1 })] }))
    const chronicle = new CivChronicle()
    chronicle.noteEvent({ type: 'civTurn', civ: 1, year: 1.1e9, tp: TP.leap, option: OPTION.go } as SimEvent)
    chronicle.noteEvent({ type: 'civContact', civ: 1, year: 1.2e9, other: 2 } as SimEvent)
    chronicle.noteEvent({ type: 'civTurn', civ: 1, year: 1.2e9 + 1, tp: TP.contact, option: -1 } as SimEvent)
    chronicle.noteEvent({ type: 'civContact', civ: 1, year: 1.25e9, other: 3 } as SimEvent)
    chronicle.noteEvent({ type: 'civTurn', civ: 1, year: 1.3e9, tp: TP.contact, option: OPTION.trade } as SimEvent)
    const view = civTabView(deps(book, chronicle), civPlaceOf(book, 10, 10, 2)!)
    expect(view.turns[0].text).toBe(`Contact: trade with the ${civName(SEED, 2)}`)
    expect(view.turns[0].when).toBe('1.3 Gyr')
    expect(view.turns[1].text).toBe('The leap: went to the stars')
    expect(view.relations.map((r) => [r.civ, r.word])).toEqual([[2, 'Trade'], [3, 'Met']])
  })

  test('a contact answered names the civ whose meeting opened it, and nobody when the opening was not heard', () => {
    const chronicle = new CivChronicle()
    chronicle.noteEvent({ type: 'civContact', civ: 4, year: 2e9, other: 5 } as SimEvent)
    chronicle.noteEvent({ type: 'civTurn', civ: 4, year: 2e9 + 1, tp: TP.contact, option: -1 } as SimEvent)
    chronicle.noteEvent({ type: 'civContact', civ: 4, year: 2.1e9, other: 6 } as SimEvent)
    chronicle.noteEvent({ type: 'civTurn', civ: 4, year: 2.2e9, tp: TP.contact, option: OPTION.border } as SimEvent)
    expect(chronicle.turnsOf(4).map((t) => t.other)).toEqual([5])
    chronicle.noteEvent({ type: 'civTurn', civ: 7, year: 2.3e9, tp: TP.contact, option: OPTION.border } as SimEvent)
    expect(chronicle.turnsOf(7).map((t) => t.other)).toEqual([-1])
  })

  test('a settled star and a colony name their civ; an ended civ leaves its epitaph on its home star', () => {
    const book = new CivBook()
    book.read(frameOf({ rows: [civRow({ id: 1, host: 10, lights: 2 })], lights: [[11, 11, 1, 0.4, 10, 0, 0, -1, -1, -1, -1, 3], [10, 10, 1, 1, 10, 0, LIGHT_FLAG.capital, -1, -1, -1, -1, -1]], epitaphs: [[4, 12, 1e9, 1.5e9, END.faded, 9, -1, 1, 0, 1, -1, 0]] }))
    expect(civPlaceOf(book, 11, 11, null)).toEqual({ civ: 1, role: 'settled', share: expect.closeTo(0.4, 5) as unknown as number })
    expect(civPlaceOf(book, 11, 11, 3)?.role).toBe('colony')
    expect(civPlaceOf(book, 10, 10, null)?.role).toBe('capitalStar')
    expect(civPlaceOf(book, 11, 11, 1)).toBeNull()
    expect(civNoteOf(SEED, book, 11, 1, 0, false)).toBe(`Its star belongs to the ${civName(SEED, 1)}`)
    const ended = civPlaceOf(book, 12, 12, null)
    expect(ended).toEqual({ civ: 4, role: 'ended', share: 0 })
    expect([civPlaceOf(book, 12, 12, 1), civPlaceOf(book, 12, 12, 2)]).toEqual([ended, null])
    const view = civTabView(deps(book), ended!)
    expect(view.ended).toBe(true)
    expect(view.lines).toEqual(['They once lived here', 'They faded', 'They lasted 500 million years and held 9 stars at most'])
  })

  test('a star where two peoples ended names the later one, so watching it reaches the whole chain (LB-132 slice B)', () => {
    const book = new CivBook()
    book.read(frameOf({ rows: [], epitaphs: [[4, 12, 1e9, 1.5e9, END.faded, 9, -1, 1, 0, 1, -1, 0], [9, 12, 1.6e9, 1.9e9, END.self, 4, -1, 1, 0, 1, -1, 0], [6, 12, 1.2e9, 1.4e9, END.faded, 2, -1, 1, 0, 0, -1, 0]] }))
    expect(civPlaceOf(book, 12, 12, null)).toEqual({ civ: 9, role: 'ended', share: 0 })
  })

  test('a place with no civ gets one line: a probe\'s mark, or the save hint on a world with complex life', () => {
    const book = new CivBook()
    book.read(frameOf({ rows: [civRow({ id: 1, host: 10, lights: 1 })], lights: [[11, -1, 1, 0, 0, 0, CIV_MARK, -1, -1, -1, -1, -1]] }))
    expect(civNoteOf(SEED, book, 11, null, 0, false)).toBe(`A probe from the ${civName(SEED, 1)} passed here`)
    expect(civNoteOf(SEED, book, 13, 1, 6, false)).toBe(SAVE_TO_WATCH)
    expect(civNoteOf(SEED, book, 13, 1, 6, true)).toBeUndefined()
    expect(civNoteOf(SEED, book, 13, 1, 3, false)).toBeUndefined()
  })

  test('a galaxy card counts the civs holding its stars and names the largest', () => {
    const book = new CivBook()
    const stars = [{ id: 10, sys: 10 }, { id: 11, sys: 11 }, { id: 12, sys: 12 }]
    const frame = frameOf({ stars, rows: [civRow({ id: 1, host: 10, lights: 2 }), civRow({ id: 2, host: 12, lights: 1 })], lights: [[10, 10, 1, 1, 10, 0, LIGHT_FLAG.capital, -1, -1, -1, -1, -1], [11, 11, 1, 0.5, 10, 0, 0, -1, -1, -1, -1, -1], [12, 12, 2, 1, 12, 0, LIGHT_FLAG.capital, -1, -1, -1, -1, -1]] })
    book.read(frame)
    const line = (members: number[]): string | null => galaxyCivLine(SEED, galaxyShares(book, new Set(members), 0))
    expect(line([10, 11, 12])).toBe(`2 civilisations · the largest: the ${civName(SEED, 1)}`)
    expect(line([12])).toBe(`1 civilisation · the ${civName(SEED, 2)}`)
    expect(line([99])).toBeNull()
  })

  test('the ask table width the page reads', () => {
    expect(CIV_ASK_COLUMNS).toBe(5)
  })
})
