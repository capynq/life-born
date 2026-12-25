import { describe, expect, test } from 'bun:test'
import { CivPresence, type CivPresenceDeps } from '../src/app/civRosterUi'
import { CivShields, type CivShieldsDeps } from '../src/app/civShields'
import { STAGE } from '../src/systems/civ/config'
import { CivBanners, type BannerItem } from '../src/ui/civBanners'
import { CivRail, type RailNewsView, type RailRowView, type RailView } from '../src/ui/civRail'
import { CivTab } from '../src/ui/civTab'
import { RailPointer } from '../src/ui/railPointer'
import { type StubElement, withStubDom } from './helpers/stubDom'

const as = <T>(node: StubElement): T => node as unknown as T
const emblems = (root: StubElement): string[] => root.find((n) => n.className === 'civ-emblem').map((n) => n.style.backgroundImage)

describe('news of a people', () => {
  test('wears the shield of the living while the people lives, and of the gone once it has ended, whatever the news is about', () => {
    withStubDom((root) => {
      const civs = new Map([[7, { id: 7, parent: -1, stage: STAGE.rising, slot: 1, flags: 0, homeHost: -1 }]])
      const epitaphs = new Map<number, unknown>()
      const book = { civs, epitaphs, homeSysOf: () => -1, worldYear: 0 }
      const hues = { hueOf: () => 2, patternOf: () => 1 }
      const shields = new CivShields(as<CivShieldsDeps>({ seed: 3, book, hues } as unknown as StubElement))
      const presence = new CivPresence(as<CivPresenceDeps>({ seed: 3, ui: root, layer: { book, hues, tally: () => ({ live: 0, starfaring: 0, lights: 0, ended: 0 }) }, shields, storage: { get: () => null, set: () => {} } } as unknown as StubElement))
      let shown: RailView | undefined
      const news = { civ: 7, at: 1, title: 'title', text: 'text', icon: 'rising' }
      Object.assign(presence, { roster: { rows: () => [], troubled: () => 0, news }, rail: { render: (view: RailView) => void (shown = view), flash: () => {} } })
      const render = (): RailNewsView => {
        ;(presence as unknown as { renderRail(at: number): void }).renderRail(0)
        return shown!.news!
      }
      const alive = render()
      expect(alive.emblem).toBe(presence.emblemOf(7, false, true))
      civs.delete(7)
      epitaphs.set(7, { parent: -1, slot: 1, ice: false, stars: false, peak: 0, homeSys: 5 })
      const gone = render()
      expect(gone.emblem).toBe(presence.emblemOf(7, true, true))
      expect(gone.emblem).not.toBe(alive.emblem)
      expect(gone.hue).not.toBe(alive.hue)
    })
  })
})

describe('an open list, tag or card repaints when a shield changes', () => {
  const row: RailRowView = { civ: 7, name: 'name', hue: '#fff', emblem: 'one', stageIcon: '', stageText: 'stage', stars: 0, badge: '', badgeIcon: '', tone: 'calm', trouble: false, sign: false, ended: false }
  const news: RailNewsView = { key: 'k', civ: 7, hue: '#fff', emblem: 'one', title: 'title', text: 'text' }
  const view = (emblem: string): RailView => ({ rows: [{ ...row, emblem }], count: 1, countTip: '', news: { ...news, emblem }, view: false, selected: -1, watching: -1 })

  test('the rail row, and the news line without announcing it again', () => {
    withStubDom((root) => {
      const rail = new CivRail(as<HTMLElement>(root), { pick: () => {}, next: () => {}, toggleView: () => {}, collapsed: () => {} }, true)
      rail.render(view('one'))
      const [line] = root.find((n) => n.className === 'civ-news')
      expect(emblems(root)).toEqual(['url(one)', 'url(one)'])
      rail.render(view('two'))
      expect(emblems(root)).toEqual(['url(two)', 'url(two)'])
      expect(line.added.filter((name) => name === 'is-in').length).toBe(1)
    })
  })

  test('the map tag', () => {
    withStubDom((root) => {
      const banners = new CivBanners(as<HTMLElement>(root))
      const item: BannerItem = { key: 'a', civ: 7, x: 0, y: 0, edge: Number.NaN, name: 'name', hue: '#fff', emblem: 'one', icon: '', count: '', warn: false, ended: false, size: 1, small: false }
      const box = { x: 0, y: 0, w: 10, h: 10 }
      banners.render([{ item, box }])
      banners.render([{ item: { ...item, emblem: 'two' }, box }])
      expect(emblems(root)).toContain('url(two)')
      expect(emblems(root)).not.toContain('url(one)')
    })
  })

  test('the card\'s list of peoples met', () => {
    withStubDom((root) => {
      const tab = new CivTab({ pickCiv: () => {} } as unknown as ConstructorParameters<typeof CivTab>[0], {} as ConstructorParameters<typeof CivTab>[1])
      const show = (emblem: string): void => (tab as unknown as { showRelations(list: unknown[]): void }).showRelations([{ civ: 8, name: 'other', hue: '#fff', emblem, word: 'Met' }])
      const painted = (): string[] => emblems((tab as unknown as { relations: StubElement }).relations)
      show('one')
      expect(painted()).toEqual(['url(one)'])
      show('two')
      expect(painted()).toEqual(['url(two)'])
      expect(root.children.length).toBe(0)
    })
  })
})

describe('a row that leaves the rail under a still pointer', () => {
  const rowOf = (civ: number): RailRowView => ({ civ, name: `n${civ}`, hue: '#fff', emblem: '', stageIcon: '', stageText: 'stage', stars: 0, badge: '', badgeIcon: '', tone: 'calm', trouble: false, sign: false, ended: false })
  const viewOf = (civs: number[]): RailView => ({ rows: civs.map(rowOf), count: civs.length, countTip: '', news: null, view: false, selected: 8, watching: -1 })

  const withPage = (run: (root: StubElement) => void | Promise<void>): Promise<void> => {
    const g = globalThis as { window?: unknown; getComputedStyle?: unknown }
    const held = [g.window, g.getComputedStyle]
    g.window = { innerWidth: 1280, innerHeight: 800 }
    g.getComputedStyle = () => ({ getPropertyValue: () => '', height: '10px', paddingBottom: '0px', maxHeight: '500px' })
    return Promise.resolve(withStubDom(run)).finally(() => {
      ;[g.window, g.getComputedStyle] = held
    })
  }

  const parts = (root: StubElement): { rail: CivRail; render: (civs: number[]) => void; wrap: (civ: number) => StubElement; plate: () => StubElement } => {
    const rail = new CivRail(as<HTMLElement>(root), { pick: () => {}, next: () => {}, toggleView: () => {}, collapsed: () => {} }, true)
    const wrap = (civ: number): StubElement => root.find((n) => n.className === 'civ-row-wrap' && n.children.some((c) => c.dataset.civ === String(civ)))[0]
    const plate = (): StubElement => root.find((n) => n.className === 'panel rail-plate')[0]
    return { rail, render: (civs) => rail.render(viewOf(civs)), wrap, plate }
  }

  test('is let go of, and the selected people has its plate again', () =>
    withPage((root) => {
      const { render, wrap, plate } = parts(root)
      render([7, 8])
      wrap(7).fire('pointerenter', { clientX: 5, clientY: 5 })
      expect(plate().parentElement).toBe(wrap(7))
      render([8])
      expect(plate().hidden).toBe(false)
      expect(plate().parentElement).toBe(wrap(8))
    }))

  test('is not taken up by the aim timer once it has gone', () => {
    const pointer = new RailPointer(() => ({ left: 100, top: 0, right: 200, bottom: 100 }), () => {})
    const g = globalThis as { setTimeout: unknown; clearTimeout: unknown }
    const held = { set: g.setTimeout, clear: g.clearTimeout }
    const waiting = new Map<number, () => void>()
    g.setTimeout = (act: () => void) => waiting.set(waiting.size + 1, act).size
    g.clearTimeout = (id: number) => waiting.delete(id)
    try {
      pointer.enter(8)
      pointer.move(10, 50)
      pointer.move(40, 50)
      pointer.enter(7)
      expect(pointer.over).toBe(8)
      expect(waiting.size).toBe(1)
      pointer.forget(7)
      expect(pointer.over).toBe(-1)
      waiting.forEach((act) => act())
      expect(pointer.over).toBe(-1)
    } finally {
      g.setTimeout = held.set
      g.clearTimeout = held.clear
    }
  })
})
