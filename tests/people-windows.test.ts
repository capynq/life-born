import { describe, expect, spyOn, test } from 'bun:test'
import { PeopleBack } from '../src/app/people/story/peopleBack'
import type { TimelineEntry } from '../src/app/civTimeline'
import type { EarlierPeople } from '../src/app/worldEarlier'
import { WorldStory, type WorldStoryPort } from '../src/app/people/story/worldStory'
import { LIVE_WAR_KEY } from '../src/app/people/story/worldStory.constants'
import type { WorldRow } from '../src/app/worldWatch'
import { WORLD_COUNTRY_NAMES, WORLD_LOG_COLUMNS } from '../src/features/worlds/frame'
import { STAGE } from '../src/systems/civ/config'
import { snapshotsOf } from '../src/systems/world/snapshot'
import type { CivTabView } from '../src/ui/civTab'
import { PeopleMore } from '../src/ui/people/peopleMore'
import type { PeopleStoryView, StoryMoment } from '../src/ui/people/peopleStory.types'
import { PeopleStory } from '../src/ui/people/peopleStory'
import type { WorldSnapshots } from '../src/worker/worldTables'
import { noTips, people, withPeople, type PeopleRig } from './helpers/peopleRig'
import { StubElement, withStubDom } from './helpers/stubDom'
import { mapOfWorld, table } from './helpers/worldHistory'
import { allAtOnce, leapYear, newRun } from './helpers/worldRun'

const asNode = (node: StubElement): HTMLElement => node as unknown as HTMLElement
const has = (root: StubElement, cls: string): StubElement[] => root.find((node) => node.className.split(' ').includes(cls))
const active = (): unknown => (globalThis.document as { activeElement: unknown }).activeElement

const LEAP = leapYear('temperate', 1)
const RUN = newRun('temperate', 1)
allAtOnce(RUN, LEAP + 1000)
const SNAPS = snapshotsOf(RUN.world)
const HOME = { sysId: 10, slot: 1 }
const ROW = { ...HOME, civ: 0, rec: 0, prev: -1, stage: STAGE.starfaring, era: RUN.world.era, year: LEAP + 1000, ended: -1, bits: 0, nextTick: -1, cls: 0, tempK: 288 } as unknown as WorldRow

/* The home world of people 0 as the page has it: its answers come when they are let through. */
function homeWorld(parent: StubElement, now: () => number): { story: WorldStory; asked: number[]; faced: number[]; turned: boolean[]; answer(): void; at: { watched: boolean; war: boolean } } {
  const at = { watched: true, war: false }
  const asked: number[] = []
  const faced: number[] = []
  const turned: boolean[] = []
  let snapshots: WorldSnapshots | null = null
  const map = mapOfWorld(RUN.world, RUN.land)
  const log = new Float64Array(RUN.world.log.flatMap((row) => row.slice(0, WORLD_LOG_COLUMNS)))
  const none = new Float64Array(0)
  const detail = { civ: 0, regions: none, countries: table(RUN.world.countries, WORLD_COUNTRY_NAMES), cities: none, wars: none, log }
  const port = {
    watch: { homeOfCiv: () => HOME, get watched() { return at.watched ? HOME : null }, rowOf: () => ROW, rows: [ROW] },
    snapshotsOf: () => snapshots,
    mapOf: () => map,
    detailOf: () => detail,
    lookBack: (rec: number) => void asked.push(rec),
    planetOf: () => ({ spec: {}, cls: 'temperate', starSeed: 1, index: 1, tempK: 288 }),
    landOfKey: () => RUN.land,
    get war() { return at.war ? { marks: [{ alpha: 1, rank: 0, sides: [0, 1], region: 7 }] } : undefined },
    face: (region: number) => void faced.push(region),
  } as unknown as WorldStoryPort
  const story = new WorldStory({ seed: 1, port, parent: asNode(parent), card: () => asNode(parent), tips: noTips, born: () => 0, farms: () => Number.NaN, turned: (open) => turned.push(open), now, emblem: () => '' })
  for (const part of ['show', 'setWorld', 'frame'] as const) {
    spyOn(story.panel.portrait, part).mockImplementation(() => {})
  }
  return { story, asked, faced, turned, at, answer: () => (snapshots = { civ: 0, snaps: SNAPS, looks: [] }) }
}

function withWindow(run: () => void): void {
  const g = globalThis as { window?: unknown }
  const held = g.window
  g.window = { addEventListener: () => {}, removeEventListener: () => {} }
  try {
    run()
  } finally {
    g.window = held
  }
}

describe('the story of a home world', () => {
  test('its log reads as moments in order; an age and a moment open its picture once the answer is there', () => {
    withWindow(() => withStubDom((ui) => {
      const at = { now: 1000 }
      const w = homeWorld(ui, () => at.now)
      const told = w.story.read(0)
      expect([w.asked, told?.ages.size, told?.war]).toEqual([[0], 0, null])
      const years = told?.moments.map((one) => one.year) ?? []
      expect(years.length).toBeGreaterThan(3)
      expect(years).toEqual([...years].sort((a, b) => a - b))
      w.story.openStage(STAGE.settled, asNode(ui))
      expect([w.asked.length, w.story.panel.isOpen]).toEqual([2, false])
      w.answer()
      w.story.tick()
      expect([w.story.panel.isOpen, w.turned]).toEqual([true, [true]])
      const shown = (): string => (w.story.panel.root as unknown as StubElement).find((node) => node.className.includes('look-back-chip') && node.className.includes('is-on'))[0].dataset.tip
      const settled = shown()
      expect(w.story.read(0)?.ages.has(STAGE.settled)).toBe(true)
      const last = told?.moments.at(-1)?.key ?? ''
      w.story.openYear(last, asNode(ui))
      at.now += 600
      w.story.tick()
      expect(shown()).not.toBe(settled)
      w.story.shut()
      expect([w.story.panel.isOpen, w.turned]).toEqual([false, [true, false]])
    }))
  })

  test('its living war turns the globe to it; a world the page does not watch tells nothing', () => {
    withWindow(() => withStubDom((ui) => {
      const w = homeWorld(ui, () => 1000)
      w.at.war = true
      expect(w.story.read(0)?.war?.pair).toHaveLength(2)
      w.story.openYear(LIVE_WAR_KEY, asNode(ui))
      expect(w.faced).toEqual([7])
      w.at.watched = false
      expect(w.story.read(0)).toBeNull()
    }))
  })
})

describe('the window of the look-back', () => {
  const moment = (key: string, over: Partial<StoryMoment> = {}): StoryMoment => ({ key, icon: '', tip: `Tip ${key}`, when: '2 Myr', leads: true, ...over })
  const view = (moments: StoryMoment[]): PeopleStoryView => ({ name: 'Rin', earlier: [{ key: '7', emblem: '', tip: 'The Ola', leads: true }], ages: [{ key: '1', icon: '', tip: 'Farms', state: 'now', look: true }, { key: '5', icon: '', tip: 'Stars', state: 'off', look: false }], moments })

  test('every picture leads where it says, one that leads nowhere is no key, and the focus goes in and comes back', () => {
    withStubDom((ui) => {
      const did: string[] = []
      const from = new StubElement('button')
      ui.append(from)
      from.focus()
      const story = new PeopleStory(asNode(ui), noTips, { age: (key) => did.push(`age ${key}`), earlier: (key) => did.push(`earlier ${key}`), moment: (key) => did.push(`moment ${key}`), turned: (open) => did.push(open ? 'open' : 'shut') })
      story.open(view([moment('a', { count: 3 }), moment('b', { leads: false }), moment('c', { pair: ['#f00', '#00f'] })]), asNode(from))
      expect(active() === story.root).toBe(true)
      ui.find((node) => node.tag === 'button' && node.dataset.story !== undefined).forEach((node) => node.click())
      expect(did).toEqual(['open', 'earlier 7', 'age 1', 'moment a', 'moment c'])
      expect([has(ui, 'story-count').map((node) => node.textContent), has(ui, 'story-war').length, has(ui, 'story-none')[0].hidden]).toEqual([['3'], 1, true])
      story.close()
      expect([story.isOpen, active() === from, did.at(-1)]).toEqual([false, true, 'shut'])
    })
  })

  test('a refill keeps the focus on the same picture, and on the window when that picture is gone', () => {
    withStubDom((ui) => {
      const story = new PeopleStory(asNode(ui), noTips, { age: () => {}, earlier: () => {}, moment: () => {}, turned: () => {} })
      story.open(view([moment('a'), moment('b')]), asNode(ui))
      const of = (key: string): StubElement => ui.find((node) => node.dataset.story === key)[0]
      of('b').focus()
      story.show(view([moment('a'), moment('b'), moment('c')]))
      expect(active() === of('b')).toBe(true)
      story.show(view([moment('c')]))
      expect(active() === story.root).toBe(true)
      story.show(view([]))
      expect(has(ui, 'story-none')[0].hidden).toBe(false)
    })
  })
})

describe('the look-back while its words change', () => {
  const moment = (key: string, over: Partial<StoryMoment> = {}): StoryMoment => ({ key, icon: '', tip: `Tip ${key}`, when: '2 Myr', leads: true, ...over })
  const view = (moments: StoryMoment[], age = 'Farms · since 2 Myr ago'): PeopleStoryView => ({ name: 'Rin', earlier: [], ages: [{ key: '1', icon: '', tip: age, state: 'now', look: true }], moments })
  const of = (ui: StubElement, key: string): StubElement => ui.find((node) => node.dataset.story === key)[0]

  test('a press that spans a refresh still lands, and an open tip takes the new words', () => {
    withStubDom((ui) => {
      const did: string[] = []
      const tipped: string[] = []
      const tips = { ...noTips, owns: (el: unknown) => el === of(ui, 'b'), show: (_: unknown, html: string) => void tipped.push(html), hide: () => void tipped.push('hidden') } as unknown as typeof noTips
      const story = new PeopleStory(asNode(ui), tips, { age: (key) => did.push(`age ${key}`), earlier: () => {}, moment: (key) => did.push(`moment ${key}`), turned: () => {} })
      story.open(view([moment('a'), moment('b', { count: 2 }), moment('c')]), asNode(ui))
      const pressed = [of(ui, 'b'), of(ui, '1')]
      tipped.length = 0
      story.show(view([moment('new'), moment('b', { count: 3, when: '3 Myr', tip: 'Newer' }), moment('c'), moment('d')], 'Farms · since 3 Myr ago'))
      expect([of(ui, 'b') === pressed[0], of(ui, '1') === pressed[1], pressed.every((node) => node.isConnected)]).toEqual([true, true, true])
      pressed.forEach((node) => node.click())
      expect(did).toEqual(['moment b', 'age 1'])
      expect(has(ui, 'story-moment').map((node) => node.dataset.story)).toEqual(['new', 'b', 'c', 'd'])
      expect([has(ui, 'story-count')[0].textContent, has(pressed[0], 'story-when')[0].textContent, pressed[1].attributes['aria-label']]).toEqual(['3', '3 Myr', 'Farms · since 3 Myr ago'])
      expect([tipped.filter((html) => html.includes('Newer')).length, tipped.filter((html) => html === 'hidden').length]).toEqual([1, 1])
    })
  })

  test('it stays at its newest moment, unless the player has scrolled back', () => {
    withStubDom((ui) => {
      const story = new PeopleStory(asNode(ui), noTips, { age: () => {}, earlier: () => {}, moment: () => {}, turned: () => {} })
      const row = (story.root as unknown as StubElement).find((node) => node.className === 'story-moments')[0]
      const scroll = Object.defineProperty(Object.assign(row, { scrollTop: 0, clientHeight: 100 }), 'scrollHeight', { get: () => row.children.length * 50 })
      const list = ['a', 'b', 'c', 'd'].map((key) => moment(key))
      story.open(view(list), asNode(ui))
      expect(scroll.scrollTop).toBe(200)
      scroll.scrollTop = 100
      story.show(view([...list, moment('e')]))
      expect(scroll.scrollTop).toBe(250)
      scroll.scrollTop = 20
      story.show(view([...list, moment('e'), moment('f')]))
      expect(scroll.scrollTop).toBe(20)
    })
  })
})

describe('the look-back of the people on the card', () => {
  interface Opened {
    r: PeopleRig
    world: ReturnType<typeof homeWorld>
    flown: unknown[]
    hourglass(): StubElement
    story(): StubElement | undefined
  }
  function withBack(run: (o: Opened) => void): void {
    let world: Opened['world'] | null = null
    const flown: unknown[] = []
    withPeople((r) => {
      r.book.indexOfSys.set(10, 0)
      r.select('p0', 0)
      r.tick()
      run({ r, world: world as unknown as Opened['world'], flown, hourglass: () => r.part('people-back'), story: () => has(r.ui, 'people-story')[0] })
    }, {
      civs: [people({ id: 0, born: 50 }), people({ id: 9 })],
      back: (on) => {
        world = homeWorld(on.ui as unknown as StubElement, on.now)
        return new PeopleBack({ ...on, seed: 1, tips: noTips, world: world.story, year: () => LEAP + 2000, fly: (_, at) => flown.push(at) })
      },
    })
  }

  test('the hourglass opens and shuts it, and says so', () => {
    withBack(({ r, hourglass, story }) => {
      expect(story()).toBeUndefined()
      hourglass().click()
      expect([r.desk.card.isOpen, hourglass().attributes['aria-expanded'], has(r.ui, 'story-name')[0].textContent !== '']).toEqual([true, 'true', true])
      expect(has(r.ui, 'story-moment').length).toBeGreaterThan(3)
      hourglass().click()
      expect([story(), hourglass().attributes['aria-expanded']]).toEqual([undefined, 'false'])
    })
  })

  test('a moment of their world opens its picture, and both go with the people', () => {
    withBack(({ r, world, hourglass, story }) => {
      hourglass().click()
      has(r.ui, 'story-moment')[0].click()
      world.answer()
      r.at.now += 100
      r.tick()
      expect([world.story.panel.isOpen, world.turned]).toEqual([true, [true]])
      r.at.watched = 9
      r.desk.watchTurned()
      expect([r.who(), world.story.panel.isOpen, story()]).toEqual(['People 9', false, undefined])
    })
  })

  test('a moment among the stars flies to its star, and one whose star is gone is no key', () => {
    withBack(({ r, flown, hourglass }) => {
      const entry = (seq: number, sys: number): TimelineEntry => ({ seq, year: LEAP + 1500 + seq, icon: 'stars', dim: false, tip: 'A new star', place: { sys } }) as TimelineEntry
      spyOn(r.timeline, 'entriesOf').mockReturnValue([entry(1, 10), entry(2, 77)])
      hourglass().click()
      const at = (key: string): StubElement => r.ui.find((node) => node.dataset.story === key)[0]
      at('s1').click()
      expect([flown, at('s2').tag]).toEqual([[{ sys: 10 }], 'span'])
    })
  })

  test('it is read anew once a second while it stands', () => {
    withBack(({ r, world, hourglass }) => {
      hourglass().click()
      const looks = (): number => r.ui.find((node) => node.className.includes('story-age') && node.className.includes('is-key')).length
      world.answer()
      r.tick()
      expect(looks()).toBe(0)
      r.at.now += 1100
      r.tick()
      expect(looks()).toBeGreaterThan(0)
    })
  })

  test('a people from before opens the height of its own time', () => {
    withBack(({ r, world, hourglass }) => {
      const peak = { key: '', rec: 5, civ: 5, index: 2, icon: '', tip: '' }
      const real = world.story.read.bind(world.story)
      spyOn(world.story, 'read').mockImplementation((civ) => {
        const told = real(civ)
        return told === null ? null : { ...told, earlier: [{ rec: 5, civ: 5, name: 'Ola', tip: 'The Ola', eras: [], peak } satisfies EarlierPeople] }
      })
      const open = spyOn(world.story, 'openEarlier').mockImplementation(() => {})
      hourglass().click()
      has(r.ui, 'story-before')[0].click()
      expect(open.mock.calls.map(([rec, index]) => [rec, index])).toEqual([[5, 2]])
    })
  })
})

describe('the panel behind more', () => {
  const full: CivTabView = { civ: 3, name: 'Rin', hue: '#fff', crest: '', ended: false, ladder: [], holds: [{ icon: '', text: '5', tip: 'Stars' }], history: null, meters: [], lines: [], turns: [{ icon: '', when: '2 Myr', text: 'A war' }], relations: [{ civ: 9, name: 'Ola', hue: '#f00', emblem: '', crest: '', word: 'met' }] }

  test('it holds their turning points and neighbours, leads to a neighbour and to their star, and goes only by its key', () => {
    withStubDom((ui) => {
      const did: unknown[] = []
      const more = new PeopleMore(asNode(ui), noTips, { pickCiv: (civ: number) => did.push(civ), body: () => did.push('body'), turned: (open) => did.push(open) } as ConstructorParameters<typeof PeopleMore>[2])
      more.show(full, null)
      expect(more.root.isConnected).toBe(false)
      more.toggle()
      more.show(full, { picture: '', name: 'Alda' })
      expect(ui.find((node) => ['A war', 'Ola'].includes(node.textContent)).length).toBe(2)
      ui.find((node) => node.tag === 'button').forEach((node) => node.click())
      expect(did).toEqual([true, 9, 'body'])
      more.show(full, null)
      expect(has(ui, 'people-body')[0].hidden).toBe(true)
      more.toggle()
      more.show(full, null)
      expect([more.isOpen, more.root.isConnected]).toEqual([false, false])
    })
  })

  test('its key on the card opens it over the card, and it goes with the card', () => {
    withPeople((r) => {
      r.select('p3', 3)
      r.tick()
      const key = r.ui.find((node) => node.attributes['aria-controls'] === 'people-more')[0]
      key.click()
      r.tick()
      expect([has(r.ui, 'people-more').length, key.attributes['aria-expanded']]).toEqual([1, 'true'])
      r.desk.close()
      r.tick()
      expect(has(r.ui, 'people-more').length).toBe(0)
    })
  })
})
