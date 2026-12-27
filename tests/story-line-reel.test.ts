import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { paintHip } from '../src/story/land/line/paintGround'
import { NearScreen } from '../src/story/land/near/nearScreen'
import { ROOM } from '../src/story/land/near/figure/figure.constants'
import { Hero } from '../src/story/land/near/figure/hero'
import { Pose } from '../src/story/land/near/figure/pose'
import { Puppet } from '../src/story/land/near/figure/puppet'
import { paintReel } from '../src/story/station/line/paintLine'
import { madeGround } from './helpers/storyAfoot'
import { lineOn } from './helpers/storyGroundLine'

const FINE = 6
const SIDE = 60
const BACK = 0xff336699

const out = () => {
  const ground = madeGround(() => ({}))
  const r = lineOn(ground, { col: ground.w / 2, row: ground.rows / 2 })
  r.run(0.3)
  return r
}

/* What of him is another point with the reel than without: how many, and how far to the right of his middle on the whole. */
function reelOf(way: number, full: number): { points: number; right: number; ink: Uint32Array } {
  const { pilot } = out()
  pilot.turn(Math.cos(way), Math.sin(way))
  const pose = new Pose()
  for (let k = 0; k < 90; k++) {
    pose.step(pilot, k / 60, null)
  }
  const p = new Puppet()
  const drawn = (reel: typeof pilot.reel): Uint32Array => {
    pilot.reel = reel
    p.begin(FINE, ROOM.wide, ROOM.high, ROOM.low, { x: 0.4, u: 0.85, d: 0.7 })
    new Hero().draw(p, pilot, pose)
    return p.cells.slice()
  }
  const [bare, ink] = [drawn(null), drawn({ full })]
  let [points, right] = [0, 0]
  ink.forEach((c, k) => {
    if (c !== bare[k]) {
      points++
      right += (k % p.w) - p.w / 2
    }
  })
  return { points, right: right / Math.max(1, points), ink }
}

describe('the reel at his hip', () => {
  test('is there while the line is on his belt', () => {
    const r = out()
    expect(r.pilot.reel?.full).toBe(1)
    r.gear.wear('glove', 'belt2')
    r.run(0.1)
    expect(r.pilot.reel).toBeNull()
  })

  test('from near is a part of him: at his right, unseen from behind, and shows how far it is wound', () => {
    const front = reelOf(Math.PI / 2, 1)
    expect(front.points).toBeGreaterThan(FINE * FINE * 4)
    expect(front.right).toBeLessThan(0)
    expect(reelOf(-Math.PI / 2, 1).points).toBeLessThan(front.points / 10)
    const half = reelOf(Math.PI / 2, 0.4)
    expect(half.ink.filter((c, k) => c !== front.ink[k]).length).toBeGreaterThan(FINE * FINE)
  })

  test('the small one makes room for it as he comes near', () => {
    const inked = (close: number): number => {
      const r = out()
      const p = new NearScreen()
      p.open(SIDE, SIDE, FINE)
      p.close = close
      p.px32.fill(BACK)
      Object.assign(r.here.view, { cx: r.pilot.col, cy: r.pilot.row, sx: SIDE / 2, sy: SIDE / 2 })
      paintHip(p, r.line)
      return p.px32.filter((c) => c !== BACK).length
    }
    expect(inked(1)).toBeGreaterThan(0)
    expect(inked(FINE)).toBe(0)
  })

  test('the small one is a wheel and no checker: its rim is one closed line, and less of it shines while it winds', () => {
    const lit = (full: number): number[][] => {
      const s = new Screen()
      s.size(20, 20, false)
      paintReel(s, 10, 10, { turn: 0, left: false }, { full, clicks: 0 })
      return [...s.px32].flatMap((c, k) => ((c & 255) > 170 ? [[k % s.w, Math.floor(k / s.w)]] : []))
    }
    const rim = lit(1)
    const beside = ([x, y]: number[]): number => rim.filter(([p, q]) => Math.max(Math.abs(p - x), Math.abs(q - y)) === 1).length
    expect(rim.filter((k) => beside(k) >= 2)).toHaveLength(12)
    expect(lit(0.5).length).toBeLessThan(rim.length / 1.5)
  })
})
