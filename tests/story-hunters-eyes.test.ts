import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import type { Beast } from '../src/story/beasts/herd/beast'
import { paintBeast } from '../src/story/beasts/paint/paintBeast'
import { eyesOf } from '../src/story/hunters/paint/eyes'
import { Sight } from '../src/story/hunters/paint/sight'
import { shineHunters } from '../src/story/hunters/paint/view'
import type { Tracks } from '../src/story/land/view/tracks'
import { Reel } from '../src/story/hints/film/reel'
import { FILMS } from '../src/story/hints/film/films'
import { DT, madeGround } from './helpers/storyAfoot'
import { hunted } from './helpers/storyHunters'

const DARK = 0xff201810

/* One hunter in the midst of the picture by night, turned this way: `y` down the picture towards him who looks. */
function seen(yaw: number, comes = false) {
  const r = hunted()
  r.stalked()
  const { hunters, here } = r
  const [who] = hunters.pack!.beasts
  const p = new Screen()
  p.size(240, 160, false)
  p.px32.fill(DARK)
  Object.assign(who.pose, { yaw, look: 0, fallen: 0, crouch: 0 })
  Object.assign(who, { does: 'walk', up: 0, sunk: 0 })
  Object.assign(here.view, { cx: who.col, cy: who.row, sx: 120, sy: 100, z: 1 })
  Object.defineProperty(hunters, 'near', { value: comes ? who : null })
  hunters.t = 2 - who.id * 1.9 + 4.6 * 1e3
  paintBeast(p, who, here, true)
  const body = p.px32.slice()
  const eyes = (sight: ReadonlySet<Beast> = new Set()): number => {
    p.px32.set(body)
    shineHunters(p, here, hunters, null, sight)
    const { x, y } = eyesOf(here, who)!
    let most = 0
    for (let j = Math.round(y) - 3; j <= y + 3; j++) {
      for (let i = Math.round(x) - 4; i <= x + 4; i++) {
        const [now, was] = [p.px32[j * p.w + i], body[j * p.w + i]]
        most = Math.max(most, (now & 255) - (was & 255) + ((now >>> 8) & 255) - ((was >>> 8) & 255))
      }
    }
    return most
  }
  return { r, hunters, here, who, p, body, eyes }
}

describe('its eyes in the dark', () => {
  test('one that comes up from below him, turned away from who looks, still gives a dim glint as it creeps and before its leap', () => {
    const [away, creeps, leaps, front] = [seen(-Math.PI / 2), seen(-Math.PI / 2, true), seen(-Math.PI / 2), seen(Math.PI / 2)]
    leaps.hunters.windsOf = () => 0.2
    expect(away.eyes()).toBe(0)
    expect(creeps.eyes()).toBeGreaterThan(12)
    expect(leaps.eyes()).toBeGreaterThan(creeps.eyes())
    expect(front.eyes()).toBeGreaterThan(leaps.eyes())
  })

  test('do not shine through what stands before it, but over its own grass and what stands behind', () => {
    const { p, here, hunters, who, body, eyes } = seen(Math.PI / 2)
    const { x, y } = eyesOf(here, who)!
    const wall = (): void => p.spread(x - 9, y - 9, x + 9, y + 9, 1, () => [90, 70, 50])
    const past = (row: number, paint: () => void): number => {
      const sight = new Sight()
      p.px32.set(body)
      sight.begins(p, here, hunters)
      sight.before(p, row)
      paint()
      sight.after(p, row)
      return eyes(sight.hidden)
    }
    const open = eyes()
    expect(open).toBeGreaterThan(40)
    expect(past(who.row + 6, wall)).toBe(0)
    expect(past(who.row + 6, () => undefined)).toBe(open)
    expect(past(who.row + 0.6, wall)).toBe(open)
    expect(past(who.row - 4, wall)).toBe(open)
  })
})

describe('one that stands in the shallows', () => {
  test('has a ring about it at all times, and none where it is dry', () => {
    for (const wet of [0, 3]) {
      const r = hunted(undefined, { ground: { ...madeGround(() => ({})), bears: true, airless: false } })
      r.here.ground!.wet.fill(wet)
      const [who] = r.hunters.pack!.beasts
      const { tracks } = r.beasts as unknown as { tracks: Tracks }
      const { rings } = tracks as unknown as { rings: { col: number; age: number }[] }
      let without = 0
      r.herd.beasts.length = 0
      for (let s = 0; s < 8; s += DT) {
        r.beasts.strays = [who]
        who.pose.going = 0
        r.beasts.step(DT, { pilot: r.pilot, ship: r.ship, aloft: false, fires: [], folk: [], foes: [] } as never)
        tracks.step(DT)
        without += s > 2 && !rings.some((k) => Math.abs(k.col - who.col) < 1) ? 1 : 0
      }
      expect(rings.length > 0).toBe(wet > 0)
      expect(without === 0).toBe(wet > 0)
    }
  })
})

describe('the picture of its leap', () => {
  test('he steps the way of the key that is lit', () => {
    const at = (toward: 'w' | 'a' | 's' | 'd', f: number): { x: number; y: number } => {
      const [p, reel] = [new Screen(), new Reel()]
      p.size(300, 200, false)
      const cue = { act: 'aside', toward, x: 150, y: 150 } as never
      const way = { key: 'wasd', how: 'press' } as const
      reel.paint(p, cue, way, 1)
      reel.step(FILMS.aside!.lasts * f)
      p.px32.fill(0)
      reel.paint(p, cue, way, 1)
      const white = [...p.px32.keys()].filter((k) => k % p.w > 136 && Math.min(p.px32[k] & 255, (p.px32[k] >>> 8) & 255, (p.px32[k] >>> 16) & 255) > 215)
      expect(white.length).toBeGreaterThan(20)
      const mean = (all: number[]): number => all.reduce((sum, k) => sum + k, 0) / all.length
      return { x: mean(white.map((k) => k % p.w)), y: mean(white.map((k) => Math.floor(k / p.w))) }
    }
    const goes = (toward: 'w' | 'a' | 's' | 'd') => ({ x: at(toward, 0.95).x - at(toward, 0.05).x, y: at(toward, 0.95).y - at(toward, 0.05).y })
    expect(goes('d').x).toBeGreaterThan(12)
    expect(goes('a').x).toBeLessThan(-12)
    expect(goes('s').y).toBeGreaterThan(8)
    expect(goes('w').y).toBeLessThan(-8)
  })
})
