import { describe, expect, spyOn, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { SLOW_RATE } from '../src/app/people/pace/dangerPace'
import { PeopleSights } from '../src/app/people/peopleSights'
import { TIDE_MS } from '../src/app/people/view/peopleState.constants'
import { StarTide } from '../src/app/people/view/starTide'
import { STAGE } from '../src/systems/civ/config'
import { escapeStep } from '../src/ui/actions'
import { ask, people, withPeople, type PeopleRig } from './helpers/peopleRig'

const two = { civs: [people(), people({ id: 9 })] }
const active = (): unknown => (globalThis.document as { activeElement: unknown }).activeElement

/* The windows a player reads over the card: each opens by its own key in the head. */
const WINDOWS: Record<string, (r: PeopleRig) => void> = {
  'the look-back': (r) => r.part('people-back').click(),
  'the panel behind more': (r) => r.ui.find((node) => node.attributes['aria-controls'] === 'people-more')[0].click(),
}

describe('while something of a people is read', () => {
  test.each(Object.entries(WINDOWS))('%s: a question of another people waits as a shield, and comes once it is shut', (_, turn) => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      turn(r)
      r.asks.push(ask(9, 0))
      r.tick()
      expect([r.who(), r.part('ask-others').children.length, r.desk.asked]).toEqual(['People 3', 1, false])
      turn(r)
      r.tick()
      expect([r.who(), r.desk.asked]).toEqual(['People 9', true])
    }, two)
  })

  test.each(Object.entries(WINDOWS))('%s: the shield brings the question at once, their own question comes over it, and another selection goes on', (_, turn) => {
    const seen = (act: (r: PeopleRig) => void): string => {
      let who = ''
      withPeople((r) => {
        r.select('p3', 3)
        r.tick()
        turn(r)
        act(r)
        r.tick()
        who = `${r.who()}${r.desk.asked ? ' asked' : ''}`
      }, two)
      return who
    }
    expect([
      seen((r) => {
        r.asks.push(ask(9, 0))
        r.tick()
        r.part('ask-others').children[0].click()
      }),
      seen((r) => r.asks.push(ask(3, 0))),
      seen((r) => r.select('p9', 9)),
    ]).toEqual(['People 9 asked', 'People 3 asked', 'People 9'])
  })

  test('W leaves the look-back of the same people open, and shuts it when another one is watched', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      WINDOWS['the look-back'](r)
      for (const watched of [3, -1, 3]) {
        r.at.watched = watched
        r.desk.watchTurned()
        expect([r.who(), r.at.looksBack]).toEqual(['People 3', true])
      }
      r.at.watched = 9
      r.desk.watchTurned()
      expect([r.who(), r.at.looksBack, r.did]).toEqual(['People 9', false, ['back 3', 'back closed']])
    }, two)
  })

  test('the card of another people never keeps the look-back of the one before', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      WINDOWS['the look-back'](r)
      r.select('p9', 9)
      r.tick()
      expect([r.who(), r.at.looksBack]).toEqual(['People 9', false])
    }, two)
  })
})

describe('what takes the card away', () => {
  test('typing a name does, and it comes back after', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      r.at.renaming = true
      r.tick()
      expect(r.shown()).toBe(false)
      r.at.renaming = false
      r.tick()
      expect(r.who()).toBe('People 3')
    })
  })

  test('Esc closes only the card of an ended people; a living one goes with the selection, step by step', () => {
    const open = { helpOpen: false, logOpen: false, following: true, closeUp: true }
    expect([escapeStep({ ...open, peopleEnded: true, watching: false }), escapeStep({ ...open, watching: true }), escapeStep(open)]).toEqual(['closePeople', 'stopWatching', 'leaveCloseUp'])
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      expect(r.desk.endedStands).toBe(false)
      r.end(3)
      r.tick()
      expect(r.desk.endedStands).toBe(true)
      r.desk.close()
      expect([r.shown(), r.desk.endedStands]).toEqual([false, false])
    })
  })

  test('a key of the head that goes hands the focus to the card, not to the page', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      for (const name of ['people-back', 'people-eye']) {
        r.part(name).hidden = false
        r.part(name).focus()
        r.end(3)
        r.tick()
        expect(active() === r.part('people-card'), name).toBe(true)
      }
    })
  })
})

describe('the clock key', () => {
  test('"run on" tells the pick the hold keeps back, lets the hold go, and its other side takes it up again', () => {
    withPeople((r) => {
      r.hold.info = { civ: 3, stage: STAGE.settled, rate: SLOW_RATE / 4, pick: 8, war: false }
      r.hold.lookedCiv = 3
      r.select('p3', 3)
      r.tick()
      expect([r.labels()[2], r.keys()[2].dataset.key]).toEqual(['Run on', 'run'])
      r.keys()[2].click()
      expect([r.hold.released, r.speed.pickCount]).toEqual([true, 0])
      r.tick()
      r.keys()[2].click()
      expect(r.hold.released).toBe(false)
    }, { civs: [people({ stage: STAGE.settled })] })
  })
})

describe('the stars beside their name', () => {
  const seen = (at: number, delta: number): { stars: number; delta: number; at: number } => ({ stars: 5, delta, at })

  test('more of the same goes on with it, the other way waits its turn, and nothing is news of a people just met', () => {
    const tide = new StarTide()
    expect([tide.of(3, seen(1, -4), 0), tide.of(3, seen(2, -1), 100)]).toEqual([0, -1])
    expect(tide.of(3, seen(3, -2), 2000)).toBe(-2)
    expect(tide.of(3, seen(4, 3), 2500)).toBe(-2)
    expect([tide.of(3, seen(4, 3), 1999 + TIDE_MS), tide.of(3, seen(4, 3), 2000 + TIDE_MS), tide.of(3, seen(4, 3), 1999 + 2 * TIDE_MS), tide.of(3, seen(4, 3), 2000 + 2 * TIDE_MS)]).toEqual([-2, 3, 3, 0])
    expect(tide.of(9, seen(5, -3), 2100 + 2 * TIDE_MS)).toBe(0)
  })

  test('its label says what was won and lost', () => {
    const labelOf = (lights: number): string => {
      let label = ''
      withPeople((r) => {
        r.timeline.observe(r.book)
        r.select('p3', 3)
        r.tick()
        r.book.rev++
        r.book.civs.set(3, people({ lights }))
        r.timeline.observe(r.book)
        r.at.now += 100
        r.tick()
        label = r.part('life-tally').attributes['aria-label']
      })
      return label
    }
    expect([labelOf(7), labelOf(2), labelOf(5)]).toEqual(['Stars they hold: 7, 2 won just now', 'Stars they hold: 2, 3 lost just now', 'Stars they hold: 5'])
  })
})

describe('the places a key flies to', () => {
  /* Who holds which star. */
  function bookOf(): { book: CivBook; hold(stars: Record<number, number>): void } {
    const book = new CivBook()
    book.civs.set(3, people()).set(9, people({ id: 9 }))
    const at = { sys: [] as number[], civ: [] as number[] }
    Object.defineProperties(book, { sys: { get: () => at.sys }, civ: { get: () => at.civ }, count: { get: () => at.sys.length } })
    spyOn(book, 'isMark').mockReturnValue(false)
    for (const sys of [40, 41, 42]) {
      book.indexOfSys.set(sys, sys)
    }
    return {
      book,
      hold: (stars) => {
        at.sys = Object.keys(stars).map(Number)
        at.civ = Object.values(stars)
        book.rev++
      },
    }
  }

  test('the star lost last while it still shines, and the one taken last between two peoples', () => {
    const { book, hold } = bookOf()
    const sights = new PeopleSights(book)
    hold({ 40: 3, 41: 3, 42: 9 })
    sights.observe()
    expect([sights.lastLost(3), sights.frontOf(3, 9)]).toEqual([-1, -1])
    hold({ 40: 3, 41: 9, 42: 9 })
    sights.observe()
    expect([sights.lastLost(3), sights.lastLost(9), sights.frontOf(3, 9), sights.frontOf(9, 3), sights.frontOf(3, 7)]).toEqual([41, -1, 41, 41, -1])
    hold({ 41: 9, 42: 9 })
    sights.observe()
    expect([sights.lastLost(3), sights.frontOf(3, 9)]).toEqual([40, 41])
    book.indexOfSys.delete(41)
    hold({ 42: 9 })
    sights.observe()
    expect([sights.frontOf(3, 9), sights.lastLost(3)]).toEqual([-1, 40])
  })

  test('the busiest lane is looked for once a frame', () => {
    const { book, hold } = bookOf()
    const sights = new PeopleSights(book)
    hold({ 40: 3, 41: 3, 42: 9 })
    spyOn(book, 'linkOf').mockImplementation((r, k) => (k === 0 && r < 2 ? 42 : -1))
    const flow = spyOn(book, 'flowToward').mockImplementation((r) => (r === 1 ? -5 : 2))
    expect([sights.busiestLane(3), sights.busiestLane(3), sights.busiestLane(9)]).toEqual([41, 41, -1])
    const calls = flow.mock.calls.length
    sights.busiestLane(3)
    expect(flow.mock.calls.length).toBe(calls)
    book.rev++
    sights.busiestLane(3)
    expect(flow.mock.calls.length).toBeGreaterThan(calls)
  })
})
