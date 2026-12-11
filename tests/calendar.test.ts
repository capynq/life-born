import { describe, expect, test } from 'bun:test'
import { actionForKey, ACTION_LABELS } from '../src/ui/actions'
import { CONTROLS } from '../src/ui/help'
import { iconSvg } from '../src/ui/icons'
import { PIN_TITLE, calendarNote, pickCalendarEntry, pinnedFirsts, tickFraction, tickTip } from '../src/ui/calendar'
import { noSubject, type FeedEntry, type FeedWorld } from '../src/ui/feedPolicy'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'

function entryOf(over: Partial<FeedEntry>): FeedEntry {
  return {
    id: 1,
    tier: 'notable',
    text: 'G1 becomes a disc galaxy',
    time: 0,
    subject: noSubject(),
    source: 'galaxy',
    count: 1,
    gone: false,
    ...over,
  }
}

function worldWith(galaxies: readonly number[]): FeedWorld {
  return {
    now: () => 0,
    bodyAt: () => undefined,
    hostStarOf: () => undefined,
    systemHabitable: () => false,
    galaxyAt: (uid) => (galaxies.includes(uid) ? { x: uid, y: 0 } : undefined),
    galaxyUid: () => undefined,
    designation: (id) => `LB-${id}`,
    planetName: () => '',
    haloName: () => undefined,
    galaxyNameOfBody: () => undefined,
  }
}

const GYR_TIME = 2.4e9 / YEARS_PER_GAME_SECOND

describe('calendar ticks', () => {
  test('a tick sits at its share of the time from the Big Bang to now', () => {
    expect(tickFraction(0, 100)).toBe(0)
    expect(tickFraction(25, 100)).toBe(0.25)
    expect(tickFraction(150, 100)).toBe(1)
    expect(tickFraction(10, 0)).toBe(0)
  })

  test('only pinned firsts become ticks', () => {
    const pinned = entryOf({ id: 1, pin: 'firstDisc', pinned: true })
    const plain = entryOf({ id: 2, pin: 'firstDisc', pinned: false })
    const notPin = entryOf({ id: 3, pinned: true })
    expect(pinnedFirsts([pinned, plain, notPin])).toEqual([pinned])
  })

  test('every pin kind has a title', () => {
    expect(Object.keys(PIN_TITLE).sort()).toEqual(['centralMerge', 'endCrunch', 'endFreeze', 'endRip', 'eraDim', 'eraPeak', 'eraWaning', 'firstCivLost', 'firstContact', 'firstDisc', 'firstGiant', 'firstKilonova', 'firstLife', 'firstMegastructure', 'firstMerger', 'firstMinds', 'firstNova', 'firstQuasar', 'firstStarfarers', 'firstTidal', 'galaxyFormed', 'galaxyUnited', 'habitableWorld', 'halfWorlds', 'lastStar', 'lastWorld', 'metalRich', 'rockyWorld', 'starBorn', 'supernova'])
  })

  test('the calendar subtitle names the late pins once they exist', () => {
    expect(calendarNote(false)).toBe('the first moments, one tick each')
    expect(calendarNote(true)).toBe('firsts and turning points')
  })

  test('the tooltip names the first, its galaxy and its age', () => {
    const disc = entryOf({ pin: 'firstDisc', pinned: true, time: GYR_TIME })
    expect(tickTip(disc, 'Fenosa', GYR_TIME)).toBe('First disc galaxy · Fenosa · 2.4 Gyr')
    expect(tickTip(disc, undefined, GYR_TIME)).toBe('First disc galaxy · 2.4 Gyr')
  })

  test('a restored row whose pin no longer exists (the dropped half-dead news) shows its own text', () => {
    const old = entryOf({ pin: 'halfDead' as never, pinned: true, time: GYR_TIME, text: 'Half of all the stars ever born have died' })
    expect(tickTip(old, undefined, GYR_TIME)).toBe('Half of all the stars ever born have died')
  })
})

describe('calendar clicks', () => {
  test('a live subject flies to the subject without the gone toast', () => {
    const calls: string[] = []
    const entry = entryOf({ pin: 'firstDisc', pinned: true, subject: { kind: 'galaxy', id: 4, uid: 4 } })
    pickCalendarEntry(entry, worldWith([4]), {
      focus: (e) => calls.push(`focus:${e.id}`),
      gone: () => calls.push('gone'),
    })
    expect(calls).toEqual(['focus:1'])
  })

  test('a vanished subject reports gone, then still flies to its remembered place', () => {
    const calls: string[] = []
    const entry = entryOf({ pin: 'firstDisc', pinned: true, subject: { kind: 'galaxy', id: 9, uid: 9 }, x: 3, y: 4 })
    pickCalendarEntry(entry, worldWith([4]), {
      focus: (e) => calls.push(`focus:${e.id}`),
      gone: (e) => calls.push(`gone:${e.id}`),
    })
    expect(calls).toEqual(['gone:1', 'focus:1'])
  })
})

describe('calendar key and button', () => {
  test('T toggles the calendar and is listed in the help', () => {
    expect(actionForKey('t')).toBe('calendar')
    expect(actionForKey('T')).toBe('calendar')
    expect(ACTION_LABELS.calendar).toEqual({ label: 'Timeline', hotkey: 'T' })
    expect(CONTROLS.some((entry) => entry.keys === 'T')).toBe(true)
    expect(iconSvg('calendar')).toContain('<path')
  })
})
