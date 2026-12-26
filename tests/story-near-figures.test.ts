import { expect, test } from 'bun:test'
import { paintLander } from '../src/story/land/view/ship/lander'
import { NEAREST } from '../src/story/land/near/near.constants'
import { NearScreen } from '../src/story/land/near/nearScreen'
import { LOW, SHIP } from '../src/story/land/land.constants'
import { newWear } from '../src/story/paint/shipWear'
import { nearAnvil, nearPlant } from '../src/story/village/roles/nearMade'
import { Giftbook } from '../src/story/village/gifts'
import { paintPerson } from '../src/story/village/folk/paintPerson'
import { NO } from '../src/story/village/folk/folk.constants'
import type { Person } from '../src/story/village/folk/person'
import { Here, type Cell } from '../src/story/land/here'
import { FIRE, HOME, living } from './helpers/storyVillage'

const SIDE = 120

function sheet(fine: number): NearScreen {
  const p = new NearScreen()
  p.open(SIDE, SIDE, fine)
  p.close = fine
  p.px32.fill(0xff336699)
  return p
}

/* A frame that has no time left. Whether she is seen in fine points. */
function seenFine(fine: number, heading: number): boolean {
  const p = sheet(fine)
  let fines = 0
  const { blit } = p
  p.blit = (...all: Parameters<typeof blit>) => {
    fines += all[4].w > SHIP.len * fine ? 1 : 0
    blit.apply(p, all)
  }
  paintLander(p, { x: 60, y: 60, z: 0, heading, bank: 0, len: SHIP.len, tilt: 1, legs: 1, sun: { x: 0.4, y: 0.3, z: 0.8 }, door: 0, heat: 0, tip: 0, moss: 0, home: 0 }, newWear(), 0)
  return fines > 0
}

test('she is seen fine half a second after she landed, however near', () => {
  for (const [fine, heading] of [[3, 0.2], [5, 1.5], [7, 2.8]]) {
    let frames = 1
    while (!seenFine(fine, heading) && frames < 2000) {
      frames++
    }
    expect(frames).toBeLessThanOrEqual(30)
  }
})

test('and when the wheel brings her nearer than she was drawn yet, she never falls back into blocks', () => {
  while (!seenFine(3, 5.8)) {
    continue
  }
  expect([4, 5, 6, 7, 2].map((fine) => seenFine(fine, 5.8))).toEqual([true, true, true, true, true])
})

test('and is seen so all the while she turns in the air, as near as one may be then', () => {
  for (let k = 0; k < 30; k++) {
    seenFine(NEAREST.ship, 4.5)
  }
  const turns = Array.from({ length: 120 }, (_, k) => seenFine(NEAREST.ship, 4.5 + (k * LOW.turn) / 60))
  expect(turns.filter((fine) => !fine)).toEqual([])
})

test('what one holds up, and his no, are hidden with him behind a wall', () => {
  const { here, folk } = living(new Giftbook())
  Object.assign(here, { hides: () => true, leafy: () => false })
  Object.assign(here.view, { cx: FIRE.col, cy: FIRE.row, sx: 60, sy: 60 })
  const [who] = folk.all
  const seen = (what: Partial<Person>): Uint32Array => {
    Object.assign(who, { col: FIRE.col, row: FIRE.row, bears: null, refuses: 0, does: 'stand', gait: -1 }, what)
    here.view.sy = 60 + here.height(who.col, who.row)
    const p = sheet(7)
    paintPerson(p, who, here, 0)
    return p.px32.slice()
  }
  const none = seen({})
  expect(seen({ bears: { kind: 'iron', shape: 1, id: 4 } })).toEqual(none)
  expect(seen({ refuses: NO.lasts / 3 })).toEqual(none)
  Object.assign(here, { hides: () => false })
  expect(seen({ refuses: NO.lasts / 3 })).not.toEqual(seen({}))
})

test('an anvil and a plant are lit and hidden by the ground that is there now', () => {
  const here = new Here()
  Object.assign(here.view, { cx: FIRE.col, cy: FIRE.row, sx: 60, sy: 60 })
  type Made = Cell & { n: number }
  const draws = [nearAnvil, (p: NearScreen, at: Made, on: Here) => nearPlant(p, at, on, 1, [200, 80, 60])]
  const other = { ...HOME, sun: { ...HOME.sun, x: -HOME.sun.x } }
  const covered = { ...HOME, cell: new Int32Array(HOME.cell.length).fill((HOME.rows - 1) * HOME.w), top: HOME.floor }
  const seen = (draw: (typeof draws)[number], ground: typeof HOME, at: Made): Uint32Array => {
    here.ground = ground
    here.view.sy = 60 + here.height(FIRE.col, FIRE.row)
    const p = sheet(5)
    draw(p, at, here)
    return p.px32.slice()
  }
  for (const draw of draws) {
    const at = { ...FIRE, n: 3 }
    const first = seen(draw, HOME, at)
    for (const ground of [other, covered]) {
      const now = seen(draw, ground, at)
      expect(now).not.toEqual(first)
      expect(now).toEqual(seen(draw, ground, { ...FIRE, n: 3 }))
    }
  }
})
