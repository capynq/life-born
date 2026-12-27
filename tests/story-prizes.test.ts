import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Dash } from '../src/story/dash/dash'
import { SILL, STORES } from '../src/story/dash/dash.constants'
import { Needs } from '../src/story/flight/needs'
import { PARTS, SPARE } from '../src/story/flight/ship.constants'
import type { Cue } from '../src/story/hints/cue'
import { FILMS } from '../src/story/hints/film/films'
import { HullCues } from '../src/story/station/hullCues'
import { Gifts } from '../src/story/station/loads/gift'
import { setInto } from '../src/story/station/ofStar'
import type { StationScene } from '../src/story/station/stationScene'
import { mean, onBroken, wrong } from './helpers/brokenRig'
import { standInPage } from './helpers/storyRig'

let away: () => void
beforeAll(() => {
  away = standInPage()
})
afterAll(() => away())

const quiet = { learn: () => {}, hear: () => {} }
const full = (): Needs => {
  const needs = new Needs()
  needs.fuel = 1
  needs.air = 1
  PARTS.forEach((k) => needs.mend(k, 1, 1))
  return needs
}

/* Her sill, about one place of it. */
const sillAt = (needs: Needs, x: number, y: number, r: number): number[] => {
  const s = new Screen()
  s.size(400, 200, false)
  const dash = new Dash()
  dash.step(1 / 60, 0)
  dash.paint(s, needs)
  const out: number[] = []
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const o = ((200 - SILL.high + y + j) * s.w + 200 + x + i) * 4
      out.push(s.px[o], s.px[o + 1], s.px[o + 2])
    }
  }
  return out
}

describe('what a dead station gave', () => {
  test('does its work at once where she wants it', () => {
    const needs = full()
    needs.fuel = 0.2
    expect(setInto('heart', needs, quiet)).toEqual(['fuel', 'air'])
    expect(needs.fuel).toBe(1)
    needs.harm('fins', 0.5)
    expect(setInto('kit', needs, quiet)).toEqual(['hull'])
    expect(needs.parts.fins).toBe(1)
    expect(needs.spare).toEqual([])
    expect(needs.state.spare).toBeUndefined()
  })

  test('stays with her while she wants nothing, is seen on her sill, and does its work by itself later', () => {
    for (const is of ['heart', 'kit'] as const) {
      const needs = full()
      const bare = sillAt(needs, STORES[is].x, STORES[is].y, 3)
      expect(setInto(is, needs, quiet)).toEqual([is])
      expect(mean(sillAt(needs, STORES[is].x, STORES[is].y, 3))).toBeGreaterThan(mean(bare) + 25)
      const later = new Needs()
      later.restore(needs.state)
      expect(later.spare).toEqual([is])
      later.step(SPARE.goesS + 1, 0, 0)
      expect(later.spare).toEqual([is])
      if (is === 'heart') {
        later.air = SPARE.empty / 2
      } else {
        later.harm('engine', 0.8)
      }
      later.step(1 / 60, 0, 0)
      expect(later.spare).toEqual([])
      expect(is === 'heart' ? later.air : later.parts.engine).toBeGreaterThan(0.95)
    }
  })

  test('is seen to go into her: the plates in her hold, and its light on the way there', () => {
    const needs = full()
    needs.hold.length = 0
    const { x, y } = STORES.plates
    const bare = mean(sillAt(needs, x, y - 2, 2))
    const into = setInto('rich', needs, quiet)
    expect(into).toEqual(['plates'])
    needs.lit.hull = 0
    expect(Math.abs(mean(sillAt(needs, x, y - 2, 2)) - bare)).toBeGreaterThan(8)

    const gifts = new Gifts()
    const s = new Screen()
    s.size(400, 200, false)
    gifts.goes('rich', into)
    gifts.step(0.5)
    gifts.paint(s, { x: 200, y: 40 })
    expect(s.px32.some((c) => (c & 0xffffff) !== 0)).toBe(true)
    gifts.step(3)
    expect(gifts.flying).toBe(false)
  })
})

describe('each act in a dead room has its own film', () => {
  const at = (scene: StationScene): Cue | undefined => new HullCues(scene).all().find((k) => k.act === 'set')

  test('a cell is gone for while he has none, unless his line can draw the door', () => {
    for (const worn of [false, true]) {
      const { f, faults } = onBroken('watch', (b) => b.faults.some((k) => k.is === 'door'), false, { gear: { wears: () => worn, wear: () => true } } as never)
      const door = wrong(faults, 'door')
      Object.assign(f.scene.walker.body, { mode: 'stand', x: door.at.x, y: 54 })
      f.go(0.3)
      const cue = at(f.scene)
      if (worn) {
        expect(cue?.way).not.toBe('cellSeek')
      } else {
        expect(cue).toMatchObject({ act: 'set', far: true, way: 'cellSeek' })
      }
    }
  })

  test('and each of them moves and is whole', () => {
    for (const is of ['cellSet', 'cableWeld', 'cellSeek', 'doorLine'] as const) {
      expect(FILMS[is].lasts).toBeGreaterThan(1)
    }
  })
})
