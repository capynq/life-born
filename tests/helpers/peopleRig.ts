import { spyOn } from 'bun:test'
import type { AskDeskDeps } from '../../src/app/askDesk'
import { AskDesk } from '../../src/app/askDesk'
import { CivBook, type CivInfo } from '../../src/app/civBook'
import type { CivHold } from '../../src/app/civHold'
import { CivTimeline } from '../../src/app/civTimeline'
import type { OpenAsk } from '../../src/app/civWatch'
import { DangerPace } from '../../src/app/people/pace/dangerPace'
import { OwnSelection } from '../../src/app/people/ownSelection'
import type { PeopleBack } from '../../src/app/people/story/peopleBack'
import { dangerOf } from '../../src/app/people/view/peopleDanger'
import { PeopleDesk } from '../../src/app/people/peopleDesk'
import type { PeopleDeskDeps } from '../../src/app/people/peopleDesk.types'
import { PeoplePace } from '../../src/app/people/pace/peoplePace'
import { PeopleSights } from '../../src/app/people/peopleSights'
import type { WatchMode } from '../../src/app/watchMode'
import type { Epitaph } from '../../src/app/civBook'
import { STAGE } from '../../src/systems/civ/config'
import { AskKeys } from '../../src/ui/askKeys'
import type { AskItemView } from '../../src/ui/ask.types'
import type { CivTabView } from '../../src/ui/civTab'
import type { SpeedControl } from '../../src/ui/speed'
import type { TipLayer } from '../../src/ui/tooltip'
import type { FrameData } from '../../src/worker/protocol'
import { StubElement, withStubDom } from './stubDom'

export const noTips = { owns: () => false, show: () => {}, hide: () => {}, clear: () => {} } as unknown as TipLayer

export function people(over: Partial<CivInfo> = {}): CivInfo {
  return { id: 3, parent: -1, homeHost: 10, slot: 1, capitalSys: -1, galaxy: 0, birthGalaxy: 0, stage: STAGE.starfaring, stageYear: 0, born: 0, lights: 5, peak: 5, tpMask: 0, flags: 0, pattern: -1, patternStart: 0, K: 0.8, P: 0.8, cover: 0.2, seatHost: 10, seatSlot: 1, lostHost: -1, lostSlot: -1, lostAt: -1, ring: 0, homeSys: 10, lostConflict: 0, dK: 0, dP: 0, endIn: -1, foe: -1, ...over }
}

export const ask = (civ: number, tp: number): OpenAsk => ({ civ, tp, cause: -1, opened: 100, deadline: 142 })
export const askKeyOf = (one: OpenAsk): string => `${one.civ}:${one.tp}`

/* A clock as the page's speed control has it. */
export class StubSpeed {
  effective = 8
  paused = false
  isLocked = false
  pickCount = 0
  setRate(rate: number): void {
    this.pickCount++
    this.effective = rate
  }
  togglePause(): void {
    this.paused = !this.paused
  }
}

export interface PeopleRig {
  desk: PeopleDesk
  ui: StubElement
  book: CivBook
  speed: StubSpeed
  asks: OpenAsk[]
  chosen: [string, number][]
  /* What the page was asked to do. */
  did: string[]
  at: { now: number; year: number; renaming: boolean; covered: boolean; paused: boolean; watched: number; looksBack: boolean }
  timeline: CivTimeline
  sights: PeopleSights
  hold: { info: CivHold['info']; released: boolean; lookedCiv: number }
  /* Their home world: its countries at war, and ruins that still stand. */
  world: { war: boolean; ruins: boolean }
  /* What is selected: a place, and the people that live there. */
  side: { place: string; civ: number; open: boolean }
  tick(): void
  close(key: string, option: number): void
  key(key: string, more?: Record<string, unknown>): void
  /* The player selects another place by a press. */
  select(place: string, civ: number): void
  end(civ: number, over?: Partial<Epitaph>): void
  part(name: string): StubElement
  shown(): boolean
  who(): string
  title(): string
  keys(): StubElement[]
  labels(): string[]
  named(label: string): StubElement
}

/* `back`: the real look-back in place of the one that only notes its calls. */
interface Start {
  civs?: CivInfo[]
  asks?: OpenAsk[]
  back?(on: { ui: HTMLElement; book: CivBook; timeline: CivTimeline; now(): number; opened(open: boolean): void }): PeopleBack
}

export function withPeople(run: (r: PeopleRig) => void, start: Start = {}): void {
  const g = globalThis as { window?: unknown }
  const held = g.window
  const at = { now: 0, year: 104, renaming: false, covered: false, paused: false, watched: -1, looksBack: false }
  const clock = spyOn(performance, 'now').mockImplementation(() => at.now)
  const heard: ((event: { type: string }) => void)[] = []
  const keyed: ((event: unknown) => void)[] = []
  g.window = {
    removeEventListener: () => {},
    addEventListener: (type: string, act: (event: never) => void, how?: object) => {
      if (type === 'keydown' && how === undefined) {
        keyed.push(act as (event: unknown) => void)
      } else if (type === 'pointerdown') {
        heard.push(act as (event: { type: string }) => void)
      }
    },
  }
  try {
    withStubDom((ui) => {
      const book = new CivBook()
      for (const info of start.civs ?? [people()]) {
        book.civs.set(info.id, info)
      }
      const speed = new StubSpeed()
      const asks = [...(start.asks ?? [])]
      const sent = new Map<string, number>()
      const taken = new Map<string, number>()
      const chosen: [string, number][] = []
      const did: string[] = []
      const side = { place: '', civ: -1, open: false }
      const now = (): number => at.now
      const timeline = new CivTimeline(1)
      const sights = new PeopleSights(book)
      const hold: PeopleRig['hold'] = { info: null, released: false, lookedCiv: -1 }
      const world: PeopleRig['world'] = { war: false, ruins: true }
      const hidden = (): boolean => ui.classList.contains('ui-hidden')
      const frame = (): FrameData => ({ worldYear: at.year, count: 0 }) as FrameData
      const mode = {
        get active() {
          return at.watched >= 0
        },
        get watched() {
          return at.watched
        },
        paceMode: 'player',
        theirRate: 0,
        goTo: () => did.push('go'),
        start: (civ: number) => {
          at.watched = civ
          did.push(`watch ${civ}`)
        },
        stop: () => {
          at.watched = -1
        },
        backToTheirPace: () => did.push('their pace'),
        noteShown: () => {},
        reframe: () => did.push('frame'),
      } as unknown as WatchMode
      const danger = new DangerPace({ speed, syncSpeed: () => {}, theirs: () => false, held: () => hold.info !== null, near: (civ) => { const info = book.civs.get(civ); return info !== undefined && dangerOf(info) === 'near' }, now, dropAtOnce: () => {} })
      const watch: AskDeskDeps['watch'] = {
        asks,
        sentOf: (one) => sent.get(askKeyOf(one)) ?? null,
        decidedOf: (one) => taken.get(askKeyOf(one)) ?? null,
        optionsOf: () => [0, 1].map((option) => ({ option, label: `Answer ${option}`, effect: `Effect ${option}`, did: '', alone: '2 in 5' })),
        choose: (one, option) => {
          chosen.push([askKeyOf(one), option])
          sent.set(askKeyOf(one), option)
        },
      }
      const view = (civ: number): CivTabView => ({ civ, name: `People ${civ}`, hue: '#fff', crest: '', ended: book.epitaphs.has(civ), ladder: [], holds: [], history: null, meters: [], lines: [], turns: [], relations: [] })
      const askDesk = new AskDesk({ seed: 1, ui: ui as unknown as HTMLElement, watch, peopleOf: view, hueOf: () => '', emblemOf: () => '', hidden, showUi: () => ui.classList.remove('ui-hidden'), now })
      const deps: PeopleDeskDeps = {
        ui: ui as unknown as HTMLElement,
        tips: noTips,
        book,
        timeline,
        side: {
          get isOpen() {
            return side.place !== ''
          },
          get place() {
            return side.place
          },
          get civ() {
            return side.civ
          },
          get open() {
            return side.open
          },
          body: { picture: '', name: 'Star' },
          onTurn: () => {},
          turnTo: (to) => {
            side.open = to === 'civ'
          },
        },
        spot: { measure: () => {} },
        mode,
        danger,
        pace: new PeoplePace({ speed: speed as unknown as SpeedControl, syncSpeed: () => {}, mode, hold: Object.assign(hold, { release: () => { hold.info = null; hold.released = true }, again: () => { hold.released = false } }), danger }),
        asks: askDesk,
        sights,
        back: start.back?.({ ui: ui as unknown as HTMLElement, book, timeline, now, opened: (open) => desk.card.setBack(open) }) ?? ({
          get isOpen() {
            return at.looksBack
          },
          toggle: (civ: number) => {
            at.looksBack = !at.looksBack
            did.push(`back ${civ}`)
          },
          looking: () => {},
          tick: () => {},
          close: () => {
            if (at.looksBack) {
              did.push('back closed')
            }
            at.looksBack = false
          },
        } as unknown as PeopleBack),
        own: new OwnSelection({ snapshot: () => ({ star: side.place, planet: 0, galaxy: 0 }) } as unknown as ConstructorParameters<typeof OwnSelection>[0], now),
        latest: frame,
        peopleOf: view,
        worldWar: () => world.war,
        ruins: () => world.ruins,
        nameOf: (civ) => `P${civ}`,
        emblemOf: () => '',
        mayAsk: (civ, on) => did.push(`ask ${civ} ${on}`),
        pick: (civ) => {
          Object.assign(side, { place: `p${civ}`, civ, open: true })
          did.push(`pick ${civ}`)
        },
        focus: () => did.push('focus'),
        clearSelection: () => Object.assign(side, { place: '', civ: -1, open: false }),
        overview: () => did.push('overview'),
        renaming: () => at.renaming,
        now,
      }
      const desk: PeopleDesk = new PeopleDesk(deps)
      new AskKeys((): AskItemView | null => (desk.asked ? (askDesk.view?.item ?? null) : null), (key, option) => askDesk.choose(key, option), () => at.covered || hidden())
      const root = desk.card.root as unknown as StubElement
      const part = (name: string): StubElement => ui.find((node) => node.className.split(' ').includes(name) || node.classList.contains(name))[0]
      const close = (key: string, option: number): void => {
        taken.set(key, option)
        sent.delete(key)
        asks.splice(asks.findIndex((one) => askKeyOf(one) === key), 1)
      }
      const keys = (): StubElement[] => part('people-keys').children
      const labels = (): string[] => keys().map((node) => node.find((one) => one.className === 'people-label')[0].textContent)
      run({
        desk, ui, book, speed, asks, chosen, did, at, side, close, part, keys, labels, timeline, sights, hold, world,
        tick: () => {
          /* As the sim does: an answer that was sent closes its ask on the next frame while the clock runs. */
          for (const [key, option] of [...sent]) {
            if (!at.paused && option >= 0) {
              close(key, option)
            }
          }
          askDesk.tick(frame())
          desk.step(false)
          desk.tick(frame())
        },
        key: (key, more = {}) => keyed.forEach((act) => act({ key, target: null, preventDefault: () => {}, ...more })),
        select: (place, civ) => {
          at.now += 100
          heard.forEach((act) => act({ type: 'pointerdown' }))
          Object.assign(side, { place, civ, open: civ >= 0 })
        },
        end: (civ, over = {}) => {
          const info = book.civs.get(civ)
          book.civs.delete(civ)
          book.epitaphs.set(civ, { homeSys: -1, born: 0, ended: at.year, cause: 4, peak: 5, parent: info?.parent ?? -1, slot: 1, ice: false, reachedStars: true, joined: -1, ascended: false, birthGalaxy: 0, ...over } as unknown as Epitaph)
        },
        shown: () => root.isConnected,
        who: () => (root.isConnected ? part('card-civ-name').textContent : ''),
        title: () => part('people-title').textContent,
        named: (label) => keys()[labels().indexOf(label)],
      })
    })
  } finally {
    g.window = held
    clock.mockRestore()
  }
}
