import { describe, expect, test } from 'bun:test'
import { CameThrough } from '../src/app/people/view/cameThrough'
import { CivBook, type Epitaph } from '../src/app/civBook'
import { CivRoster, STATUS_LOOK, type CivStatus } from '../src/app/civRoster'
import { dangerOf } from '../src/app/people/view/peopleDanger'
import { endOf, endWords, heirIdsOf, joinedIn, livesOnIn } from '../src/app/people/view/peopleEnd'
import { answerKeys, askKey, paceKey, sightKey } from '../src/app/people/view/peopleKeys'
import { stateOf, SteadyState } from '../src/app/people/view/peopleState'
import { ANY_MOMENT, CAME_THROUGH_MS, NEAR_YEARS, SIGHT_YEARS, STATE_DWELL_MS } from '../src/app/people/view/peopleState.constants'
import { taleOf } from '../src/app/people/story/peopleStoryView'
import type { CivTimeline, TimelineEntry } from '../src/app/civTimeline'
import { CIV_EPITAPH_COLUMNS, CIV_FLAG } from '../src/features/civs/frame'
import { TWILIGHT_YEARS } from '../src/features/civs/types'
import { civName } from '../src/names/civNames'
import { END, STAGE, TP } from '../src/systems/civ/config'
import { PATTERN } from '../src/systems/civ/patterns'
import type { AskItemView } from '../src/ui/ask.types'
import { KEY_TEXT } from '../src/ui/people/keyText'
import { heirsText, PEOPLE_STATE, type PeopleStateId } from '../src/ui/people/peopleText'
import { people } from './helpers/peopleRig'

const quiet = { worldWar: false, losing: false, through: false }
const LABEL_MAX = 20

describe('the state words of a people', () => {
  test('every one is a short name and one short line, without a number', () => {
    for (const { title, why } of Object.values(PEOPLE_STATE)) {
      expect(title.length, title).toBeLessThanOrEqual(24)
      expect(why.length, why).toBeLessThanOrEqual(48)
      expect(/[\d.]/.test(title + why), why).toBe(false)
    }
    for (const { label } of Object.values(KEY_TEXT)) {
      expect(label.length, label).toBeLessThanOrEqual(LABEL_MAX)
    }
  })

  test('every pattern and every stage of a living people has its own word', () => {
    const missing = Object.entries(PATTERN).filter(([, pattern]) => pattern >= 0 && ['stars', 'cities'].includes(stateOf(people({ pattern }), quiet)))
    expect(missing.map(([name]) => name)).toEqual([])
    expect([STAGE.rising, STAGE.settled, STAGE.worldwide, STAGE.spacefaring, STAGE.starfaring, STAGE.inward].map((stage) => stateOf(people({ stage }), quiet))).toEqual(['rising', 'farms', 'cities', 'space', 'stars', 'home'])
  })

  test('the most pressing comes first: a near end, one in sight, a brink just behind them, a failing sun, a war, then the pattern', () => {
    const all = people({ flags: CIV_FLAG.endured | CIV_FLAG.sunEnds, endIn: 5e6, lights: 1, pattern: PATTERN.golden, foe: 9 })
    const seen: PeopleStateId[] = [
      stateOf(all, quiet),
      stateOf({ ...all, endIn: 80e6 }, { ...quiet, through: true }),
      stateOf({ ...all, endIn: -1, flags: CIV_FLAG.twilight }, quiet),
      stateOf({ ...all, endIn: -1 }, { ...quiet, through: true }),
      stateOf({ ...all, endIn: -1, flags: CIV_FLAG.sunEnds }, quiet),
      stateOf({ ...all, endIn: -1, flags: 0 }, quiet),
      stateOf({ ...all, endIn: -1, flags: 0, pattern: PATTERN.civilWar }, quiet),
      stateOf({ ...all, endIn: -1, flags: 0, foe: -1 }, quiet),
      stateOf(people(), { ...quiet, worldWar: true }),
      stateOf(people({ pattern: PATTERN.homeGolden }), { ...quiet, worldWar: true }),
      stateOf(people({ pattern: PATTERN.plague }), { ...quiet, worldWar: true }),
    ]
    expect(seen).toEqual(['near', 'dusk', 'dusk', 'last', 'sun', 'war', 'civilWar', 'golden', 'homeWar', 'homeWar', 'plague'])
  })

  test('a failing sun is no trouble of a people that lives round many stars', () => {
    expect(stateOf(people({ flags: CIV_FLAG.sunEnds, lights: 9 }), quiet)).toBe('stars')
  })

  test('only an end that is set and close is red, one with a date in sight is amber, and a brink behind them is neither', () => {
    expect([-1, 0, NEAR_YEARS - 1, NEAR_YEARS, SIGHT_YEARS - 1, SIGHT_YEARS].map((endIn) => dangerOf({ flags: CIV_FLAG.endured, endIn }))).toEqual([null, 'near', 'near', 'dusk', 'dusk', null])
    expect([dangerOf({ flags: 0, endIn: -1 }), dangerOf({ flags: CIV_FLAG.twilight, endIn: -1 })]).toEqual([null, 'dusk'])
    expect(SIGHT_YEARS).toBe(TWILIGHT_YEARS)
    expect(Object.entries(PEOPLE_STATE).filter(([, words]) => words.mood === 'danger').map(([id]) => id)).toEqual(['near'])
    expect([PEOPLE_STATE.last.mood, PEOPLE_STATE.dusk.mood, PEOPLE_STATE.overreach.mood]).toEqual(['warn', 'warn', 'warn'])
  })
})

describe('a brink just behind them', () => {
  test('is news for its few seconds, and none of a people met with it behind them', () => {
    const book = new CivBook()
    const through = new CameThrough()
    const look = (at: number): boolean[] => {
      book.rev++
      through.observe(book, at)
      return [3, 4].map((civ) => through.fresh(civ, at))
    }
    book.civs.set(3, people())
    book.civs.set(4, people({ id: 4, flags: CIV_FLAG.endured }))
    expect(look(0)).toEqual([false, false])
    book.civs.set(3, people({ flags: CIV_FLAG.endured }))
    expect(look(50)).toEqual([true, false])
    expect(look(49 + CAME_THROUGH_MS)).toEqual([true, false])
    expect(look(50 + CAME_THROUGH_MS)).toEqual([false, false])
  })
})

describe('one sign for one thing', () => {
  test('the rail says an end in sight before all else, and an open brink before that', () => {
    const roster = new CivRoster(1)
    const boom = people({ pattern: PATTERN.boom })
    const said = [boom, { ...boom, flags: CIV_FLAG.twilight }, { ...boom, flags: CIV_FLAG.endured }, { ...boom, flags: CIV_FLAG.endured, endIn: 5e6 }, { ...boom, flags: CIV_FLAG.twilight, tpMask: 1 << (TP.brink + 8) }].map((info) => roster.statusOf(info.id, info, 0))
    expect(said).toEqual(['boom', 'dusk', 'boom', 'near', 'brink'])
  })

  test('a row wears a sign for an end in sight, and for what began a few seconds ago; what lasts is told on its plate', () => {
    const book = new CivBook()
    const roster = new CivRoster(1)
    const worn = (at: number, over: Partial<ReturnType<typeof people>>): unknown[] => {
      book.rev++
      book.civs.set(3, people(over))
      roster.observe(book, at, at)
      const [row] = roster.rows(book, at)
      return [row.status, row.sign]
    }
    expect(worn(0, { flags: CIV_FLAG.endured })).toEqual(['none', false])
    expect(worn(1, { pattern: PATTERN.plague })).toEqual(['plague', true])
    expect(worn(30, { pattern: PATTERN.plague })).toEqual(['plague', false])
    expect(worn(40, { pattern: PATTERN.overreach })).toEqual(['overreach', false])
    expect(worn(60, { flags: CIV_FLAG.twilight })).toEqual(['dusk', true])
    expect(worn(90, { endIn: 5e6 })).toEqual(['near', true])
    expect(worn(120, { tpMask: 1 << (TP.brink + 8) })).toEqual(['brink', true])
  })

  test('a war between two peoples is told once with both names, and both rows wear it for a while', () => {
    const book = new CivBook()
    const roster = new CivRoster(1)
    const told: string[] = []
    const see = (at: number, foes: [number, number]): unknown[] => {
      book.rev++
      ;[3, 9].forEach((id, k) => book.civs.set(id, people({ id, foe: foes[k] })))
      roster.observe(book, at, at)
      if (roster.news !== null && !told.includes(roster.news.text)) {
        told.push(roster.news.text)
      }
      return roster.rows(book, at).map((row) => [row.status, row.sign])
    }
    expect(see(0, [-1, -1])).toEqual([['none', false], ['none', false]])
    expect(see(10, [9, 3])).toEqual([['war', true], ['war', true]])
    expect(see(40, [9, 3])).toEqual([['war', false], ['war', false]])
    expect(see(41, [-1, -1])).toEqual([['none', false], ['none', false]])
    see(60, [-1, -1])
    expect(told).toHaveLength(1)
    expect([civName(1, 3), civName(1, 9)].every((name) => told[0].includes(name))).toBe(true)
  })

  test('what comes after a boom, a dark age or a grab for stars has its own words, and no sign', () => {
    const roster = new CivRoster(1)
    const after = [PATTERN.homeBoom, PATTERN.tradeBoom, PATTERN.darkAge, PATTERN.overreach].map((pattern) => {
      const info = people({ pattern, flags: CIV_FLAG.after })
      return [roster.statusOf(3, info, 0), PEOPLE_STATE[stateOf(info, quiet)].title]
    })
    expect(after).toEqual([['bust', 'The boom has broken'], ['shortage', 'Shortages spread'], ['recover', 'They recover'], ['pullback', 'Pulling back']])
  })

  test('the rail and the card show the same picture, and red only for an end that is near or being decided', () => {
    const roster = new CivRoster(1)
    for (const [pattern, flags, foe] of Object.values(PATTERN).filter((one) => one >= 0).flatMap((one) => [[one, 0, -1], [one, CIV_FLAG.after, -1], [one, 0, 9]])) {
      const info = people({ pattern, flags, foe })
      const icon = STATUS_LOOK[roster.statusOf(info.id, info, 0)].icon
      expect(icon, String(pattern)).toBe(PEOPLE_STATE[stateOf(info, quiet)].icon)
    }
    expect((Object.keys(STATUS_LOOK) as CivStatus[]).filter((one) => STATUS_LOOK[one].tone === 'bad')).toEqual(['brink', 'near'])
  })

  test('an end that is a fading shows a setting sun, never the blast of a brink', () => {
    expect([PEOPLE_STATE.near.icon, PEOPLE_STATE.dusk.icon, PEOPLE_STATE.last.icon]).toEqual(['dusk', 'dusk', 'dusk'])
  })
})

describe('how long a state stays', () => {
  test('a new one waits its few seconds at any clock, a danger comes at once, another people starts afresh', () => {
    const steady = new SteadyState()
    expect(steady.pick(1, 'stars', 0)).toBe('stars')
    expect(steady.pick(1, 'trade', 10)).toBe('stars')
    expect(steady.pick(1, 'golden', STATE_DWELL_MS)).toBe('golden')
    expect(steady.pick(1, 'near', STATE_DWELL_MS + 1)).toBe('near')
    expect(steady.pick(1, 'stars', STATE_DWELL_MS + 2)).toBe('near')
    expect(steady.pick(2, 'trade', STATE_DWELL_MS + 3)).toBe('trade')
  })

  test('words that a loss denies go at once; others keep their time', () => {
    for (const shown of ['stars', 'boom', 'still'] as const) {
      const steady = new SteadyState()
      steady.pick(1, shown, 0)
      expect(steady.pick(1, 'losing', 10)).toBe('losing')
      expect(steady.pick(1, shown, 20)).toBe('losing')
    }
    const golden = new SteadyState()
    golden.pick(1, 'golden', 0)
    expect(golden.pick(1, 'losing', 10)).toBe('golden')
  })

  test('the time left is told in round steps, never less than it is, and changes as slowly', () => {
    const steady = new SteadyState()
    steady.pick(1, 'near', 0)
    const looks = [[24e6, 0], [4e6, 100], [4e6, 1], [ANY_MOMENT, 1], [8e6, 1], [-1, 1]]
    let at = 0
    expect(looks.map(([endIn, turns]) => steady.within(endIn, (at += turns === 1 ? STATE_DWELL_MS : turns)))).toEqual([30e6, 30e6, 5e6, 0, 10e6, 10e6])
  })
})

describe('the three keys', () => {
  const run = (): void => {}

  test('the first shows what happens to them, and their home when there is nothing to show', () => {
    const all = { war: run, lost: run, trade: run, home: run, seat: run }
    const without = (...gone: ('war' | 'lost' | 'trade' | 'home')[]): string => sightKey({ ...all, ...Object.fromEntries(gone.map((one) => [one, null])) }).id
    expect([without(), without('war'), without('war', 'lost'), without('war', 'lost', 'trade'), without('war', 'lost', 'trade', 'home')]).toEqual(['war', 'lost', 'trade', 'home', 'seat'])
  })

  test('the second is one switch, wanted when a brink is coming', () => {
    expect([askKey(false, false, run), askKey(true, false, run), askKey(false, true, run), askKey(true, true, run)].map((key) => [key.id, key.look])).toEqual([['ask', 'off'], ['ask', 'on'], ['ask', 'wanted'], ['ask', 'on']])
  })

  test('the third is the clock; slower and faster are two keys', () => {
    expect([paceKey({ kind: 'slow', rate: 1 }, run), paceKey({ kind: 'theirs' }, run), paceKey({ kind: 'run', rate: 1 }, run), paceKey({ kind: 'slowed' }, run), paceKey({ kind: 'still' }, run)].map((key) => [key.id, key.label])).toEqual([['slow', 'Slow down'], ['slow', 'Slow down'], ['run', 'Run on'], ['slowed', 'Slowed for you'], ['still', 'Run on']])
  })

  test('a question fills all three; with three answers "let them decide" goes to the head', () => {
    const item = (n: number): AskItemView => ({ key: '1:0', tp: TP.contact, icon: 'ask', title: '', question: '', options: Array.from({ length: n }, (_, option) => ({ option, label: `A${option}`, effect: '', did: '' })), left: '', sent: null, over: false, said: '' })
    const labels = (n: number): (string | null)[] => {
      const { keys, let: alone } = answerKeys(item(n), run)
      return [...keys.map((key) => key.label), alone?.label ?? null]
    }
    expect(labels(2)).toEqual(['A0', 'A1', 'Let them decide', null])
    expect(labels(3)).toEqual(['A0', 'A1', 'A2', 'Let them decide'])
  })
})

describe('the end of a people', () => {
  const nameOf = (civ: number): string => `P${civ}`
  const epitaph = (over: Partial<Epitaph> = {}): Epitaph => ({ homeSys: 10, born: 1e9, ended: 4.2e9, cause: END.faded, peak: 5, parent: -1, slot: 1, ice: false, reachedStars: true, joined: -1, ascended: false, birthGalaxy: 0, ...over }) as Epitaph

  test('its cause, its whole life, and no one that lives on', () => {
    const book = new CivBook()
    book.epitaphs.set(1, epitaph())
    expect(endOf(book, 1, nameOf)).toMatchObject({ title: 'They faded', why: 'After 3.2 billion years · no one lives on', mood: 'ended' })
    expect(endOf(book, 2, nameOf)).toBeNull()
  })

  test('one that broke apart names its heirs, the largest first; an older breakaway is none', () => {
    const book = new CivBook()
    book.epitaphs.set(1, epitaph())
    book.civs.set(5, people({ id: 5, parent: 1, born: 4.2e9, lights: 3 }))
    book.civs.set(6, people({ id: 6, parent: 1, born: 4.2e9, lights: 8 }))
    book.civs.set(4, people({ id: 4, parent: 1, born: 3e9, lights: 20 }))
    expect(heirIdsOf(book, 1)).toEqual([6, 5])
    expect(endOf(book, 1, nameOf)).toMatchObject({ title: 'They broke apart', why: 'After 3.2 billion years · two peoples live on' })
    book.civs.clear()
    book.epitaphs.set(6, epitaph({ parent: 1, born: 4.2e9, ended: 5e9 }))
    expect(endOf(book, 1, nameOf)).toMatchObject({ title: 'They broke apart', why: 'After 3.2 billion years · no one lives on' })
    expect(heirsText(1)).toBe('one people lives on')
  })

  test('one that joined another reads as a union, not a death, through later unions too', () => {
    const book = new CivBook()
    book.epitaphs.set(1, epitaph({ cause: END.other, joined: 7 }))
    book.civs.set(7, people({ id: 7 }))
    expect(endOf(book, 1, nameOf)).toEqual({ title: 'They joined the P7', why: 'After 3.2 billion years · they live on as one people', icon: 'union', mood: 'joined' })
    book.civs.clear()
    book.epitaphs.set(7, epitaph({ id: 7, cause: END.other, joined: 9 }))
    book.civs.set(9, people({ id: 9 }))
    expect(livesOnIn(book, 1)).toBe(9)
    book.civs.clear()
    book.epitaphs.set(9, epitaph({ id: 9 }))
    expect(endOf(book, 1, nameOf)).toMatchObject({ why: 'After 3.2 billion years · and that people is gone now too', mood: 'ended' })
  })

  test('one that ascended went by its own choice, and one overrun was ended by others', () => {
    const book = new CivBook()
    book.epitaphs.set(1, epitaph({ cause: END.self, ascended: true }))
    book.epitaphs.set(2, epitaph({ cause: END.other }))
    expect(endOf(book, 1, nameOf)).toMatchObject({ title: 'They ascended', why: 'By their own choice, after 3.2 billion years' })
    expect(endOf(book, 2, nameOf)?.title).toBe('Another civilisation ended them')
  })
})

describe('the look-back', () => {
  const entry = (seq: number, year: number, place: TimelineEntry['place']): TimelineEntry => ({ seq, year, icon: 'war', tip: `Moment ${seq}`, place, dim: false }) as unknown as TimelineEntry

  test('a star people has all its moments, the oldest first, and those with a place lead there', () => {
    const book = new CivBook()
    book.civs.set(3, people({ parent: 1 }))
    book.indexOfSys.set(40, 0)
    const entries = [entry(1, 900, { sys: 40 }), entry(2, Number.NaN, null), entry(3, 500, { sys: 41 })]
    const timeline = { entriesOf: () => entries, stagesOf: () => new Map() } as unknown as CivTimeline
    const { view, leads } = taleOf({ seed: 1, book, timeline }, 3, null, 1000)
    expect(view.moments.map((one) => [one.key, one.leads])).toEqual([['s2', false], ['s3', false], ['s1', true]])
    expect(leads.get('s1')).toEqual({ at: { sys: 40 } })
    expect(view.moments[0].when).toBe('earlier')
    expect(view.ages.map((one) => one.state)).toEqual(['now'])
  })

  test('moments of the home world that look alike and are told at the same time are one picture with their number', () => {
    const book = new CivBook()
    book.civs.set(3, people({ stage: STAGE.starfaring }))
    const timeline = { entriesOf: () => [], stagesOf: () => new Map() } as unknown as CivTimeline
    const moment = (key: string, icon: string, year: number) => ({ key, icon, tip: `${icon} ${key}`, when: '', year })
    const told = { ages: new Set<number>(), earlier: [], war: null, moments: [moment('a', 'war', 1e6), moment('b', 'truce', 1e6 + 1), moment('c', 'war', 1e6 + 2), moment('d', 'war', 9e8)] }
    const { view, leads } = taleOf({ seed: 1, book, timeline }, 3, told, 1e9)
    expect(view.moments.map((one) => [one.key, one.count ?? 1])).toEqual([['a', 2], ['b', 1], ['d', 1]])
    expect(view.moments[0].tip).toStartWith('2 like this, the last · war c')
    expect(leads.get('a')).toEqual({ world: 'c' })
  })

  test('the ages of a people born on its world stand in order, up to now', () => {
    const book = new CivBook()
    book.civs.set(3, people({ stage: STAGE.worldwide }))
    const timeline = { entriesOf: () => [], stagesOf: () => new Map([[STAGE.rising, 0], [STAGE.settled, 10]]) } as unknown as CivTimeline
    expect(taleOf({ seed: 1, book, timeline }, 3, null, 1000).view.ages.map((one) => one.state)).toEqual(['on', 'on', 'now', 'off', 'off'])
  })
})

describe('the news of an end', () => {
  const row = (id: number, joined: number, ascended: number): number[] => {
    const out = new Array<number>(CIV_EPITAPH_COLUMNS).fill(0)
    out[0] = id
    out[10] = joined
    out[11] = ascended
    return out
  }
  const frame = { civEpitaphs: Float64Array.from([row(2, -1, 0), row(3, 7, 0), row(4, -1, 1)].flat()) }

  test('says the same as the card: a union and an ascent by name, else the cause', () => {
    expect(endWords(1, { civ: 2, cause: END.faded }, frame)).toBe('they faded')
    expect(endWords(1, { civ: 3, cause: END.other }, frame)).toBe(`they joined the ${civName(1, 7)}`)
    expect(endWords(1, { civ: 4, cause: END.self }, frame)).toBe('they ascended')
    expect(endWords(1, { civ: 9, cause: END.self }, frame)).toBe('they ended themselves')
    expect([joinedIn(frame, 2), joinedIn(frame, 3), joinedIn(frame, 9)]).toEqual([-1, 7, -1])
  })
})
