import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Card } from '../src/story/dash/card/card'
import { answerOf } from '../src/story/dash/answer/answers'
import { nextOf, type Asked } from '../src/story/dash/answer/asks'
import { Needs } from '../src/story/flight/needs'
import { PARTS } from '../src/story/flight/ship.constants'
import type { Act, Cue } from '../src/story/hints/cue'
import { FRAME, SHEET } from '../src/story/hints/film/film.constants'
import { FILMS, type Variant } from '../src/story/hints/film/films'
import { placeOf, Reel } from '../src/story/hints/film/reel'
import { MANNERS, type Way } from '../src/story/hints/hints.constants'
import { Hints } from '../src/story/hints/hints'
import { Lore } from '../src/story/lore/lore'

/* It knows of no world. */
const BLIND = { key: () => 'q' as const, where: () => null }

const W = 720
const H = 450
const screen = (): Screen => {
  const s = new Screen()
  s.size(W, H, false)
  return s
}
const cue = (act: Act, more: Partial<Cue> = {}): Cue => ({ act, x: 300, y: 250, ...more })
const LEFT = MANNERS.take.mouse

/* What a film shows at each of so many moments, as one number a moment. */
const seen = (calm: boolean, act: Act, film?: Variant, moments = 16): number[] => {
  const reel = new Reel(calm)
  const lasts = calm ? 3.2 : FILMS[film ?? act].lasts
  return Array.from({ length: moments }, () => {
    const s = screen()
    reel.paint(s, cue(act, { film }), LEFT, 1)
    reel.step(lasts / moments)
    return Bun.hash.crc32(new Uint8Array(s.px32.buffer))
  })
}

describe('a moving hint', () => {
  test('every act has a film that moves and comes round, its key going down in it', () => {
    for (const [name, film] of Object.entries(FILMS)) {
      const act = (name in MANNERS ? name : 'scan') as Act
      expect(film.lasts).toBeGreaterThan(1)
      expect(film.down[1]).toBeGreaterThan(film.down[0])
      expect(new Set(seen(false, act, name as Variant)).size).toBeGreaterThan(5)
    }
    for (const act of Object.keys(MANNERS) as Act[]) {
      expect(FILMS[act]).toBeDefined()
    }
  })
  test('for calm eyes it is two still pictures', () => {
    for (const act of Object.keys(MANNERS) as Act[]) {
      expect(new Set(seen(true, act)).size).toBe(2)
    }
  })
  test('shows the very load he bears', () => {
    const paint = (load: Cue['load']): number => {
      const s = screen()
      const reel = new Reel()
      reel.step(0.4)
      reel.paint(s, cue('take', { load }), LEFT, 1)
      return Bun.hash.crc32(new Uint8Array(s.px32.buffer))
    }
    expect(paint('iron')).not.toBe(paint('green'))
  })
  test('of a gift shows what it makes of the one who gets it, by the key and by the mouse', () => {
    const paint = (makes: Cue['makes'], way: Way): number => {
      const s = screen()
      const reel = new Reel()
      reel.paint(s, cue('give', { load: 'green', makes }), way, 1)
      reel.step(FILMS.give.lasts * 0.85)
      reel.paint(s, cue('give', { load: 'green', makes }), way, 1)
      return Bun.hash.crc32(new Uint8Array(s.px32.buffer))
    }
    for (const way of [MANNERS.give.mouse, MANNERS.give.keys]) {
      expect(new Set(([undefined, 'smith', 'carrier', 'gardener'] as const).map((k) => paint(k, way))).size).toBe(4)
    }
  })
  test('covers neither him nor the one he deals with, however they stand', () => {
    const p = { w: W, h: H }
    const covered: string[] = []
    for (let x = 60; x <= 660; x += 50) {
      for (let y = 110; y <= 390; y += 20) {
        for (const [dx, dy] of [[0, 0], [24, 0], [-24, 0], [10, 16], [-40, -20], [0, 30], [60, 8]]) {
          const clear = [{ x, y, half: 8, high: 40 }, { x: x + dx, y: y + dy, half: 6, high: 17 }]
          for (const hang of [undefined, y + dy + 4]) {
            const at = placeOf(p, { x: x + dx, y: y + dy - 17, hang, clear })
            if (clear.some((k) => at.x < k.x + k.half && at.x + SHEET.w > k.x - k.half && at.y < k.y && at.y + SHEET.h > k.y - k.high)) {
              covered.push(`${x},${y} ${dx},${dy} ${hang}`)
            }
          }
        }
      }
    }
    expect(covered).toEqual([])
  })
  test('stands over its thing, beside one at the top, under one it would cover, and always whole in the picture', () => {
    const p = { w: W, h: H }
    expect(placeOf(p, { x: 300, y: 250 })).toEqual({ x: 300 - SHEET.w / 2, y: 250 - FRAME.over - SHEET.h })
    expect(placeOf(p, { x: 300, y: 250, hang: 260 }).y).toBe(260 + FRAME.over)
    expect(placeOf(p, { x: 300, y: 20 }).x).toBeGreaterThan(300)
    expect(placeOf(p, { x: 500, y: 20 }).x + SHEET.w).toBeLessThan(500)
    for (const x of [-50, 0, 360, 720, 900]) {
      for (const y of [-50, 0, 60, 225, 450, 600]) {
        const at = placeOf(p, { x, y })
        expect(at.x).toBeGreaterThanOrEqual(FRAME.rim)
        expect(at.x + SHEET.w).toBeLessThanOrEqual(W - FRAME.rim)
        expect(at.y).toBeGreaterThanOrEqual(FRAME.top)
        expect(at.y + SHEET.h).toBeLessThanOrEqual(H - FRAME.foot)
      }
    }
  })
  test('of two at one thing only one film is shown', () => {
    const hints = new Hints(new Lore(), { mouse: true })
    const s = screen()
    const acts = new Set<Act | undefined>()
    for (let t = 0; t < 9; t += 1 / 30) {
      hints.step(1 / 30, { place: 'map', cues: () => [cue('leap'), cue('read')] })
      hints.paint(s)
      acts.add(hints.film?.act)
    }
    expect(acts.has('read') && acts.has('leap')).toBe(false)
  })
})

describe('what she tells of herself', () => {
  test('the key goes from one gauge to the next, each hurt part by itself, and then there is none', () => {
    const needs = new Needs()
    const asked: Asked[] = []
    for (let k = nextOf(needs, null); k !== null; k = nextOf(needs, k)) {
      asked.push(k)
    }
    const hurt = PARTS.filter((k) => needs.hurt(k))
    expect(asked.map((k) => k.of)).toEqual(['fuel', ...hurt.map(() => 'hull' as const), 'air', 'clock'])
    expect(asked.filter((k) => k.of === 'hull').map((k) => k.part)).toEqual(hurt)
    Object.assign(needs, { fuel: 0.1, air: 0.1 })
    expect(nextOf(needs, null, 'water')?.of).toBe('hull')
    expect(nextOf(needs, null, 'iron')?.of).toBe('fuel')
    expect(nextOf(needs, { of: 'fuel', part: null }, 'iron')?.of).toBe('air')
    PARTS.forEach((k) => (needs.parts[k] = 1))
    expect(nextOf(needs, { of: 'fuel', part: null })).toEqual({ of: 'hull', part: null })
  })
  test('a card opens for what is asked, goes when nothing is, and shows another once what helps was found out', () => {
    const needs = new Needs()
    const lore = new Lore()
    const card = new Card(needs, BLIND, true)
    const paint = (): number => {
      const s = screen()
      card.paint(s, { x: 300, y: 300 })
      return Bun.hash.crc32(new Uint8Array(s.px32.buffer))
    }
    const empty = paint()
    const run = (on: boolean): number => {
      for (let t = 0; t < 1; t += 1 / 60) {
        card.step(1 / 60, on ? answerOf(needs, lore, 'air', null) : null)
      }
      return paint()
    }
    const asks = run(true)
    expect(card.open).toBeGreaterThan(0.95)
    expect(asks).not.toBe(empty)
    expect(run(false)).toBe(empty)
    lore.note('sky', 'life')
    expect(run(true)).not.toBe(asks)
  })
})
