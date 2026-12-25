import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Here } from '../src/story/land/here'
import { VEIL } from '../src/story/land/view/sky/clouds.constants'
import { paintClouds, type Weather } from '../src/story/land/view/sky/clouds'
import { HOP } from '../src/story/land/land.constants'

const W = 720
const H = 450
const WET: Weather = { dry: false, dust: [200, 120, 60] }
const BARE = 0xff00ff00 | 0
const RIM = { x: 0, y: 0, r: Infinity }

/* How many cells of the picture are not under the cloud, `ran` far along it. */
function bareAt(q: number, shut: boolean, ran = 0): number {
  const p = Object.assign(Object.create(Screen.prototype) as Screen, { w: W, h: H, px32: new Uint32Array(W * H).fill(BARE) })
  const here = new Here()
  Object.assign(here.view, { cx: 680, cy: 350, sx: W / 2, sy: H / 2, z: 0.42 })
  paintClouds(p, here, q, { x: W / 2, y: H / 2, ran: { x: ran, y: ran * 0.3 }, shut }, RIM, WET)
  return p.px32.reduce((n, c) => n + (c === (BARE >>> 0) ? 1 : 0), 0)
}

describe('the cloud between two places of one world', () => {
  test('has no gap in which another land could be seen to change', () => {
    for (const ran of [0, 90, 260, 700, 1500]) {
      expect(bareAt(HOP.over, true, ran)).toBe(0)
    }
  })

  test('has gaps, and is open round her, when she comes from the stars', () => {
    expect(bareAt(HOP.over, false)).toBeGreaterThan(1000)
  })

  test('is gone before she is down', () => {
    expect(bareAt(VEIL.gone, true)).toBe(W * H)
  })
})
