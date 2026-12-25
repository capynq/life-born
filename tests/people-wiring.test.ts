import { expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { CivTimeline } from '../src/app/civTimeline'
import { SLOW_RATE } from '../src/app/people/pace/dangerPace'
import { attachPeople, type PeopleParts } from '../src/app/people/peopleWiring'
import { STAGE } from '../src/systems/civ/config'
import type { FrameData } from '../src/worker/protocol'
import type { OpenAsk } from '../src/app/civWatch'
import { ask, noTips, people, StubSpeed } from './helpers/peopleRig'
import { withStubDom, type StubElement } from './helpers/stubDom'

const FAST = SLOW_RATE * 32

interface Wired {
  parts: PeopleParts
  speed: StubSpeed
  ui: StubElement
  at: { now: number; covered: boolean }
  chosen: [number, number][]
  step(): void
  key(key: string): void
}

/* The people's card wired as the page wires it, with a home people on it whose end is near. */
function wired(run: (r: Wired) => void, asks: OpenAsk[] = []): void {
  const g = globalThis as { window?: unknown }
  const held = g.window
  const keyed: ((event: unknown) => void)[] = []
  g.window = { addEventListener: (type: string, act: (event: unknown) => void) => void (type === 'keydown' && keyed.push(act)), removeEventListener: () => {} }
  try {
    withStubDom((ui) => {
      const book = new CivBook()
      book.civs.set(3, people({ stage: STAGE.settled, endIn: 5e6 }))
      const at = { now: 1000, covered: false }
      const chosen: [number, number][] = []
      const now = (): number => at.now
      const speed = Object.assign(new StubSpeed(), { effective: FAST, attachStepBase: () => {} })
      const latest = { worldYear: 100, count: 0, id: [], sysId: [] } as unknown as FrameData
      const nothing = (): void => {}
      const page = {
        layer: { book },
        watch: { asks, sentOf: () => (chosen.length > 0 ? chosen[0][1] : null), decidedOf: () => null, optionsOf: () => [4, 6].map((option) => ({ option, label: `Answer ${option}`, effect: '', did: '', alone: '' })), choose: (one: OpenAsk, option: number) => chosen.push([one.civ, option]) },
        people: { of: (civ: number) => ({ civ, name: '', hue: '', crest: '', ended: false, ladder: [], holds: [], history: null, meters: [], lines: [], turns: [], relations: [] }) },
        presence: { hueOf: () => '', emblemOf: () => '', targetOf: () => null, pick: nothing, biggest: () => 3, picked: -1, setWorlds: nothing, setTips: nothing },
        timeline: new CivTimeline(1),
        held: false,
      }
      const port = { seed: 1, ui, client: { latest, command: nothing }, focus: nothing, autopilot: () => false, covered: () => at.covered, pace: { attachHold: nothing, sync: nothing, dropAtOnce: nothing } }
      const wiring = {
        speed,
        syncSpeed: nothing,
        camera: { zoom: 1 },
        now,
        tips: noTips,
        selector: { snapshot: () => ({ star: 10, planet: null, galaxy: null, following: true }), planet: null, clear: nothing },
        cam: { busy: () => true, flyToSelection: nothing, resetView: nothing },
        controls: { onTheirPace: nothing, onRelease: nothing },
        card: { renaming: false, spot: { measure: nothing }, peopleSide: { isOpen: true, place: 'p3', civ: 3, open: true, body: { picture: '', name: '' }, onTurn: nothing, turnTo: nothing } },
        showUi: nothing,
        lifeWatch: { setMindsAction: nothing },
      }
      const parts = attachPeople(page as unknown as Parameters<typeof attachPeople>[0], port as unknown as Parameters<typeof attachPeople>[1], wiring as unknown as Parameters<typeof attachPeople>[2])
      const step = (): void => {
        at.now += 100
        parts.step()
        parts.tick(latest)
      }
      const key = (name: string): void => keyed.forEach((act) => act({ key: name, target: null, preventDefault: nothing }))
      run({ parts, speed, ui, at, chosen, step, key })
    })
  } finally {
    g.window = held
  }
}

test('a clock the game slowed is saved at the pace the player had', () => {
  wired(({ parts, speed, step }) => {
    step()
    step()
    expect([speed.effective, parts.restingSpeed(speed.effective), parts.restingSpeed(0)]).toEqual([SLOW_RATE, FAST, 0])
  })
})

test.each([['W', undefined], ["the rail's eye", 3]])('%s while the clock is slowed: their pace keeps it slow, and leaving them gives back the pace from before the danger', (_, civ) => {
  wired(({ parts, speed, step }) => {
    step()
    step()
    parts.toggleWatch(civ)
    step()
    step()
    expect([parts.mode.watched, speed.effective <= SLOW_RATE, parts.restingSpeed(speed.effective)]).toEqual([3, true, FAST])
    parts.toggleWatch(civ)
    expect([parts.mode.watched, speed.effective]).toEqual([-1, FAST])
  })
})

test.each([['1', 4], ['2', 6], ['3', -1]])('the number key %s answers the question on the card, once', (key, option) => {
  wired(({ parts, chosen, step, key: press }) => {
    step()
    step()
    expect(parts.asking).toBe(true)
    press('4')
    press('0')
    expect(chosen).toEqual([])
    press(key)
    press(key)
    expect(chosen).toEqual([[3, option]])
  }, [ask(3, 5)])
})

test('the number keys answer nothing before the card is up, under a window or with the UI hidden', () => {
  wired(({ ui, at, chosen, step, key }) => {
    key('1')
    step()
    step()
    at.covered = true
    key('1')
    at.covered = false
    ui.classList.add('ui-hidden')
    key('1')
    ui.classList.remove('ui-hidden')
    expect(chosen).toEqual([])
    key('1')
    expect(chosen).toEqual([[3, 4]])
  }, [ask(3, 5)])
})
