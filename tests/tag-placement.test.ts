import { describe, expect, test } from 'bun:test'
import { boxesMeet, boxMeetsDisc, TagBoard, type TagAsk, type TagDisc } from '../src/ui/tagPlacement'
import { CivBanners, type BannerItem, type Box } from '../src/ui/civBanners'
import { withStubDom, type StubElement } from './helpers/stubDom'
import { SystemTags, type PlacedTags } from '../src/app/systemTags'
import { CIV_ICONS } from '../src/ui/civIcons.constants'
import { trimmedIcon } from '../src/ui/trimmedIcon'
import { HELD_GAP_PX } from '../src/ui/tagPlacement.constants'

const W = 1440
const H = 900
const TAU = 2 * Math.PI

function ask(key: string, x: number, y: number, rank: number, over = false): TagAsk {
  return { key, x, y, r: 14, w: over ? 150 : 60, h: over ? 22 : 16, rank, over }
}

/* Seven worlds going round a swarm, two of them with a banner as well as a name, and a panel on the left. */
function system(t: number): { asks: TagAsk[]; discs: TagDisc[] } {
  const asks: TagAsk[] = []
  const discs: TagDisc[] = [{ x: 720, y: 450, r: 80 }]
  for (let k = 0; k < 7; k++) {
    const a = k * 1.7 + t / (1 + k)
    const d = 105 + k * 38
    const x = 720 + d * Math.cos(a)
    const y = 450 + d * Math.sin(a)
    discs.push({ x, y, r: 14 })
    asks.push(ask(`n${k}`, x, y, k))
    if (k < 2) {
      asks.push(ask(`w${k}`, x, y, 1000 + k, true))
    }
  }
  return { asks, discs }
}

describe('a world with a people', () => {
  const banner = { key: 'w1', name: 'Sypavi colony', size: 0 } as unknown as BannerItem
  const place = (own: number, ring: number, panels: Box[] = []): PlacedTags =>
    new SystemTags().place(
      { names: [{ text: 'Quiyaya c', x: 290, y: 170, r: own, size: 1 }], discs: [{ x: 290, y: 170, r: own }, { x: 240, y: 150, r: 7 }] },
      [{ key: 'w1', civ: 1, x: 290, y: 170, r: ring, role: 'colony' }],
      () => banner,
      { name: () => ({ w: 60, h: 16 }), banner: () => ({ w: 116, h: 22 }) },
      panels,
      W,
      H,
    )

  test('keeps its banner and its name whether its rings and moons or its people reach further', () => {
    for (const [own, ring] of [[2, 7], [10, 7], [14, 7], [4, 9]]) {
      const placed = place(own, ring)
      expect([placed.banners.length, placed.names.length]).toEqual([1, 1])
    }
  })

  test('gives up its name before its banner', () => {
    const placed = place(10, 7, [{ x: 0, y: 480, w: W, h: H - 480 }, { x: 0, y: 0, w: 800, h: H }, { x: 940, y: 0, w: W - 940, h: H }])
    expect([placed.banners.length, placed.names.length]).toEqual([1, 0])
  })
})

describe('the tags of a system', () => {
  test('a placed tag lies whole on the screen and touches no world, no star, no panel and no other tag, however the worlds move', () => {
    const board = new TagBoard()
    const panels = [{ x: 0, y: 0, w: 480, h: H }]
    let shown = 0
    for (let step = 0; step < 400; step++) {
      const { asks, discs } = system((step * TAU) / 120)
      const placed = [...board.place(asks, discs, panels, W, H).values()]
      shown += placed.length
      placed.forEach((b, i) => {
        expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H).toBe(true)
        expect(discs.some((d) => boxMeetsDisc(b, d, HELD_GAP_PX - 1))).toBe(false)
        expect(panels.some((p) => boxesMeet(b, p, 0))).toBe(false)
        expect(placed.some((o, j) => j !== i && boxesMeet(b, o, 0))).toBe(false)
      })
    }
    expect(shown / 400).toBeGreaterThan(7)
  })

  test('with room for one, the most important tag stays and the least important gives way', () => {
    const board = new TagBoard()
    const asks = [ask('small', 60, 20, 1), ask('banner', 60, 20, 1000), ask('big', 60, 20, 5)]
    const placed = board.place(asks, [{ x: 60, y: 20, r: 14 }], [], 150, 40)
    expect([...placed.keys()]).toEqual(['banner'])
  })

  test('a tag keeps its side while that side is free, so names do not hop as the worlds move', () => {
    const board = new TagBoard()
    const spots = new Set<number>()
    for (let step = 0; step < 100; step++) {
      const x = 300 + step
      const box = board.place([ask('a', x, 300, 1)], [{ x, y: 300, r: 14 }], [], W, H).get('a')!
      spots.add(box.x - x)
    }
    expect(spots.size).toBe(1)
    const pushed = board.place([ask('a', 399, 300, 1)], [{ x: 399, y: 300, r: 14 }, { x: 440, y: 300, r: 10 }], [], W, H).get('a')!
    expect(pushed.x).toBeLessThan(399)
    const back = board.place([ask('a', 399, 300, 1)], [{ x: 399, y: 300, r: 14 }], [], W, H).get('a')!
    expect(back.x).toBe(pushed.x)
  })
})

describe('the crown in a banner', () => {
  test('comes without the empty rows of its icon, so it centres on the words beside it', () => {
    const rows = CIV_ICONS.crown.filter((row) => /[^.]/.test(row)).length
    expect(rows).toBeLessThan(CIV_ICONS.crown.length)
    expect(trimmedIcon('crown').rows).toBe(rows)
  })
})

describe('the banner that sizes are read from', () => {
  const BANNER: BannerItem = { key: 'w1', civ: 1, edge: Number.NaN, x: 0, y: 0, name: 'Sypavi colony', hue: '#fff', emblem: '', icon: '', count: '', size: 0, warn: false, ended: false, small: false }
  test('takes no box on the page, so the guide outlines a banner that is really there', () => {
    withStubDom((root) => {
      const banners = new CivBanners(root as unknown as HTMLElement)
      const onPage = (): StubElement[] => root.find((node) => /(^| )civ-banner( |$)/.test(node.className) && !node.hidden)
      expect(banners.measure(BANNER)).toEqual({ w: 10, h: 10 })
      expect(onPage()).toEqual([])
      banners.render([{ item: BANNER, box: { x: 5, y: 6, w: 10, h: 10 } }])
      expect(onPage().length).toBe(1)
      expect(onPage()[0].style.transform).toBe('translate(5px, 6px)')
      banners.measure({ ...BANNER, name: 'Another' })
      expect(onPage().length).toBe(1)
    })
  })
})

test('a tag goes clear of a soft disc while it can, lies over one rather than give way, and never on a hard one', () => {
  const board = new TagBoard()
  const world = ask('n', 700, 400, 1)
  const right: TagDisc = { x: 760, y: 400, r: 30, soft: true }
  const put = (discs: TagDisc[], boxes: Box[] = []): Box | undefined => board.place([world], discs, boxes, W, H).get('n')
  const free = put([])!
  expect(free.x).toBeGreaterThan(world.x)
  const aside = put([right])!
  expect(boxMeetsDisc(aside, right, 0)).toBe(false)
  expect(put([])).toEqual(aside)
  const everywhere: TagDisc = { x: 700, y: 400, r: 300, soft: true }
  expect(put([everywhere])).toEqual(aside)
  expect(new TagBoard().place([world], [everywhere], [], W, H).get('n')).toEqual(free)
  expect(put([{ ...everywhere, soft: false }])).toBeUndefined()
})
