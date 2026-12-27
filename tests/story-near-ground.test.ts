import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import type { Ground } from '../src/story/land/ground/ground'
import { GroundCues } from '../src/story/hints/groundCues'
import type { Here } from '../src/story/land/here'
import { Near } from '../src/story/land/near/near'
import { AHEAD, NEAREST } from '../src/story/land/near/near.constants'
import { FineGround } from '../src/story/land/near/ground/fineGround'
import type { Grounds } from '../src/story/land/near/ground/fineSheet'
import { tiles } from '../src/story/land/near/ground/tiles'
import { NearScreen } from '../src/story/land/near/nearScreen'
import { resample } from '../src/story/land/near/resample'
import { paintLoad, type Load } from '../src/story/hands/things/load'
import type { Phase } from '../src/story/land/landScene'
import { CloudShade } from '../src/story/rod/paint/dimmed'
import type { View } from '../src/story/land/view/groundView'
import { Afar } from '../src/story/village/afar'
import { landing, quietNews, withWorker } from './helpers/storyGround'
import { DT, madeGround } from './helpers/storyAfoot'

const WIDE = 720
const HIGH = 450
const HELD = { first: 0, many: 0, r0: 0, r1: 1 }
const BLUE = 0xff996633
const GREEN = 0xff339966
const FLAT = madeGround(() => ({}))

const plain = (ink: number): Ground => ({ ...FLAT, ink: new Uint32Array(FLAT.w * FLAT.h).fill(ink), tones: new Uint16Array(FLAT.w * FLAT.h) })
const alone = (now: Ground): Grounds => ({ now, was: null, show: 1 })

function settled(z: number): Near {
  const near = new Near(z)
  near.fit(WIDE, HIGH)
  for (let k = 0; k < 200; k++) {
    near.step(DT, NEAREST.foot)
  }
  return near
}

/* The view with its middle at a cell. */
function viewOn(near: Near, cx: number, cy: number): View {
  const view = { cx, cy, sx: Math.round(near.w / 2), sy: Math.round(near.h / 2), z: 1 }
  near.middle(view.sx, view.sy, { x: view.sx, y: view.sy })
  return view
}

function sheetFor(near: Near): NearScreen {
  const sheet = new NearScreen()
  sheet.open(near.w, near.h, near.fine)
  sheet.px32.fill(0xff000000)
  return sheet
}

/* So many ms go by with each look at the clock. */
const LOOK = 0.02

function withClock(what: () => void): void {
  const { now } = performance
  let t = 0
  performance.now = () => (t += LOOK)
  try {
    what()
  } finally {
    performance.now = now
  }
}

/* Nearer to the one than to the other: the small things of a ground are lighter and darker. */
const isBlue = (c: number): boolean => ((c >>> 16) & 255) > ((c >>> 8) & 255)

describe('the ground from near', () => {
  test('is laid up to its last cells on every side, and beyond them', () => {
    const g = plain(BLUE)
    for (const z of [3, 7]) {
      const near = settled(z)
      for (const [cx, cy] of [[near.half.x, near.half.y], [g.w - near.half.x, g.h - near.half.y]]) {
        const view = viewOn(near, Math.round(cx), Math.round(cy))
        const sheet = sheetFor(near)
        new FineGround().lay(sheet, alone(g), view, near, [HELD])
        const out = new Screen()
        out.size(WIDE, HIGH, false)
        resample(sheet, out, near.z, near.fx, near.fy)
        expect(out.px32.every(isBlue)).toBe(true)
      }
    }
  })

  test('lies in the shade of a cloud, which goes on with it and goes with it', () => {
    const near = settled(5)
    const view = viewOn(near, 400, 300)
    const on = alone(plain(BLUE))
    const cloud = (col: number): Grounds => ({ ...on, shade: new CloudShade().under([{ col: col + FLAT.at.col, row: 300 + FLAT.at.row, whole: 1 }]) })
    const lit = sheetFor(near)
    new FineGround().lay(lit, on, view, near, [HELD])
    const ground = new FineGround()
    const sheet = sheetFor(near)
    const same = (want: Grounds): boolean => {
      const other = sheetFor(near)
      new FineGround().lay(other, want, view, near, [HELD])
      return sheet.px32.every((c, k) => c === other.px32[k])
    }
    const lays = (what: Grounds, frames: number): void => {
      for (let k = 0; k < frames; k++) {
        ground.lay(sheet, what, view, near, [HELD])
      }
    }
    lays(cloud(400), 1)
    const mid = ((near.h * near.fine) >> 1) * sheet.wide + (sheet.wide >> 1)
    expect((sheet.px32[mid] >>> 8) & 255).toBeLessThan(((lit.px32[mid] >>> 8) & 255) * 0.8)
    lays(cloud(430), 3)
    expect(same(cloud(430))).toBe(false)
    lays(cloud(430), 30)
    expect(same(cloud(430))).toBe(true)
    lays(on, 30)
    expect(same(on)).toBe(true)
  })

  test('that is made anew comes cell by cell through the old one, and is never coarse', () => {
    const near = settled(7)
    const [was, now] = [plain(BLUE), plain(GREEN)]
    const view = viewOn(near, 400, 300)
    const fine = new FineGround()
    const sheet = sheetFor(near)
    expect(fine.fineOf(near, true)).toBe(1)
    while (fine.fineOf(near, true) === 1) {
      fine.ahead(alone(was), view, near, performance.now() + AHEAD)
    }
    const share = (on: Grounds): number => {
      expect(fine.fineOf(near, true)).toBe(7)
      fine.lay(sheet, on, view, near, [HELD])
      return sheet.px32.reduce((n, c) => n + (isBlue(c) ? 0 : 1), 0) / sheet.px32.length
    }
    expect(share(alone(was))).toBe(0)
    for (const show of [0, 0.25, 0.5, 0.75]) {
      expect(share({ now, was, show })).toBeCloseTo(show, 1)
    }
    expect(share(alone(now))).toBe(1)
  })

  test('is made ready in small slices while the view comes nearer and goes back', () => withClock(() => {
    const g = plain(BLUE)
    const near = new Near(1)
    near.fit(WIDE, HIGH)
    const fine = new FineGround()
    const view = viewOn(near, 400, 300)
    const long: number[] = []
    const ahead = (): void => {
      const from = performance.now()
      fine.ahead(alone(g), view, near, from + AHEAD)
      long.push(performance.now() - from)
    }
    for (let k = 0; k < 9000 && !tiles.has(7); k++) {
      ahead()
    }
    expect(tiles.has(7)).toBe(true)
    let shown = 1
    for (let k = 0; k < 120; k++) {
      near.step(DT, NEAREST.foot)
      near.turn(k < 20 ? -1 : 0)
      ahead()
      const many = fine.fineOf(near, true)
      expect(many).toBeGreaterThanOrEqual(shown)
      shown = many
      if (many > 1) {
        const sheet = new NearScreen()
        sheet.open(near.w, near.h, many)
        fine.lay(sheet, alone(g), viewOn(near, 400, 300), near, [HELD])
        expect(sheet.px32.every(isBlue)).toBe(true)
      }
    }
    expect(fine.fineOf(near, true)).toBe(7)
    for (let k = 0; k < 240; k++) {
      ahead()
      near.step(DT, NEAREST.foot)
      near.turn(k > 60 && k < 90 ? 1 : 0)
      const sheet = new NearScreen()
      sheet.open(near.w, near.h, fine.fineOf(near, true))
      if (sheet.fine > 1) {
        const from = performance.now()
        fine.lay(sheet, alone(g), viewOn(near, 400, 300), near, [HELD])
        long.push(performance.now() - from)
      }
    }
    expect(near.z).toBe(1)
    expect(Math.max(...long)).toBeLessThan(AHEAD + LOOK * 4)
  }))
})

describe('the mark of people far off', () => {
  test('stands on their side of the picture however near one looks, and is found where it is seen', () => {
    for (const z of [1, 2, 2.6, 3, 7]) {
      const near = settled(z)
      const view = viewOn(near, 680, 360)
      const here = { ground: FLAT, view, x: (c: number) => c - view.cx + view.sx, flat: (r: number) => r - view.cy + view.sy } as unknown as Here
      const afar = new Afar(here)
      const stands = (col: number, row: number): { x: number; y: number } => {
        Object.assign(afar, { find: () => ({ hamlet: null, village: { id: 1 }, at: { col, row } }) })
        for (let k = 0; k < 60; k++) {
          afar.step(0.1, null, near, 0, true)
        }
        expect(afar.hit(afar.foot.x, afar.foot.y - 10 / near.z)).toBe(true)
        expect(afar.hit(afar.foot.x, afar.foot.y - 20 / near.z)).toBe(false)
        return { x: near.across(afar.foot.x), y: near.down(afar.foot.y) }
      }
      const [north, south, west, east] = [stands(680, -900), stands(680, 1700), stands(-900, 360), stands(2300, 360)]
      expect(north.y).toBeGreaterThan(0)
      expect(north.y).toBeLessThan(HIGH / 2 - 60)
      expect(south.y).toBeGreaterThan(HIGH / 2 + 60)
      expect(south.y).toBeLessThan(HIGH)
      expect(west.x).toBeGreaterThan(0)
      expect(west.x).toBeLessThan(WIDE / 4)
      expect(east.x).toBeGreaterThan((WIDE / 4) * 3)
      expect(east.x).toBeLessThan(WIDE)
    }
  })

  test('is not there while a house stands in the picture, nor for one who never heard of them', () => {
    const near = settled(1)
    const view = viewOn(near, 680, 360)
    const share = (house: { col: number; row: number }, knows: boolean): number => {
      const hamlets = [{ hearth: { col: 680, row: 1700 }, huts: [{ ...house, r: 8 }] }]
      const here = { ground: { ...FLAT, hamlets }, view, x: (c: number) => c - view.cx + view.sx, flat: (r: number) => r - view.cy + view.sy } as unknown as Here
      const afar = new Afar(here)
      for (let k = 0; k < 60; k++) {
        afar.step(0.1, null, near, 0, knows)
      }
      return afar.share
    }
    expect([share({ col: 680, row: 1690 }, true), share({ col: 690, row: 370 }, true), share({ col: 680, row: 1690 }, false)]).toEqual([1, 0, 0])
  })
})

test('when her world is lost while he looks from near, space has the whole picture and the pointer again', () => {
  withWorker((worker) => {
    const { scene, says, go, input } = landing(worker)
    Object.assign(input, { px: 600, py: 100, lens: { z: 1, x: 0, y: 0 } })
    Object.assign(scene, { near: new Near(2) })
    scene.near.fit(WIDE, HIGH)
    const lens = (): unknown => Reflect.get(input, 'lens')
    let size: number[] = []
    scene.ports.done = () => {
      input.see(1, 0, 0)
      size = [scene.w, scene.h]
    }
    go(30, () => scene.phase === 'set' || scene.phase === 'foot' || scene.phase === 'low')
    scene.phase = 'aboard' as Phase
    go(3)
    expect(scene.near.z).toBe(2)
    const cues = new GroundCues(scene, input, () => undefined)
    expect([cues.place, cues.cues().length > 0]).toEqual(['aboard', true])
    says.news = quietNews({ prep: null })
    go(0.1)
    expect([scene.phase, cues.place, cues.cues()]).toEqual(['aboard', 'none', []])
    go(5, () => scene.phase === 'none')
    expect(scene.phase).toBe('none')
    expect(scene.near.z).toBe(1)
    expect(lens()).toEqual({ z: 1, x: 0, y: 0 })
    expect([input.mx, input.my]).toEqual([600, 100])
    expect(size).toEqual([WIDE, HIGH])
  })
})

/* The share of its cells that are one flat ink, among those it covers whole. */
function flatCells(kind: Load, shape: number): number {
  const p = new NearScreen()
  p.open(60, 60, 6)
  p.px32.fill(0)
  paintLoad(p, { kind, shape }, 30, 30, 1)
  let [all, flat] = [0, 0]
  for (let k = 0; k < 60 * 60; k++) {
    const cell = Array.from({ length: 36 }, (_, o) => p.px32[(Math.floor(k / 60) * 6 + Math.floor(o / 6)) * 360 + (k % 60) * 6 + (o % 6)])
    if (cell.every((c) => c !== 0)) {
      all++
      flat += new Set(cell).size === 1 ? 1 : 0
    }
  }
  expect(all).toBeGreaterThan(8)
  return flat / all
}

test('what lies loose is drawn in fine points from near, not in blocks', () => {
  const kinds: [Load, number][] = [...Array.from({ length: 6 }, (_, k): [Load, number] => ['iron', k]), ['water', 0], ['green', 0], ['lens', 0], ['gleam', 0], ['jar', 0], ['sheaf', 0], ['gourd', 0], ['hoops', 0]]
  const blocks = kinds.map(([kind, shape]) => [kind, shape, flatCells(kind, shape)] as const)
  expect(blocks.filter(([, , share]) => share > 0.5)).toEqual([])
})
