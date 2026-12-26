import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Answers, helpsOf } from '../src/story/dash/answer/answers'
import { PICTURES } from '../src/story/dash/answer/answer.constants'
import { PLACES, SILL } from '../src/story/dash/dash.constants'
import { Needs } from '../src/story/flight/needs'
import { PARTS } from '../src/story/flight/ship.constants'
import { clearOfAll, type Body } from '../src/story/hints/near/clear'
import { paintHint } from '../src/story/hints/paintHints'
import type { Act, Cue } from '../src/story/hints/cue'
import { LINES, MANNERS, RESTS, SIGNS, SMALL, TIMES } from '../src/story/hints/hints.constants'
import { Hints } from '../src/story/hints/hints'
import { Lore } from '../src/story/lore/lore'

const cue = (act: Act): Cue => ({ act, x: 100, y: 100 })
const kept = () => {
  const lore = new Lore()
  const hints = new Hints(lore, { mouse: true })
  const run = (secs: number, ...acts: Act[]): Act | null => {
    for (let t = 0; t < secs; t += 1 / 60) {
      hints.step(1 / 60, { place: 'foot', cues: () => acts.map(cue) })
    }
    return hints.cue?.act ?? null
  }
  return { lore, hints, run }
}

describe('a hint', () => {
  test('waits a moment, then stands by what can be done, the most wanted first', () => {
    const { run } = kept()
    expect(run(0.2, 'take', 'scan')).toBeNull()
    expect(run(1, 'take', 'scan')).toBe('take')
    expect(run(1)).toBeNull()
  })
  test('rests once the act was done a few times, and comes back beside one who hesitates', () => {
    const { hints, run } = kept()
    for (let i = 0; i < TIMES.rests; i++) {
      expect(run(1, 'take')).toBe('take')
      hints.did('take')
      run(1)
    }
    expect(hints.film).toBeNull()
    for (let i = 0; i < TIMES.rests * (TIMES.keys - 1); i++) {
      expect(run(1, 'take')).toBe('take')
      expect(hints.film).toBeNull()
      hints.did('take')
      run(1)
    }
    expect(run(TIMES.back - 1, 'take')).toBeNull()
    expect(run(2, 'take')).toBe('take')
    expect(hints.film?.act).toBe('take')
  })
  test('moves until the act was done a few times; then the key alone is left, and moves again beside one who hesitates', () => {
    const { lore, hints, run } = kept()
    run(1, 'take')
    expect(hints.film?.act).toBe('take')
    lore.restore({ kinds: [], acts: { take: TIMES.rests } })
    expect(run(1, 'take')).toBe('take')
    expect(hints.film).toBeNull()
    const { hints: again, lore: known, run: wait } = kept()
    known.restore({ kinds: [], acts: { take: TIMES.rests * TIMES.keys } })
    wait(TIMES.back + 1, 'take')
    expect(again.film?.act).toBe('take')
  })
  test('what is new to him goes before what he has done already', () => {
    const { lore, run } = kept()
    lore.restore({ kinds: [], acts: { take: TIMES.rests } })
    expect(run(1, 'take', 'scan')).toBe('scan')
  })
  test('gives way to the next when it is not followed, and comes round again', () => {
    const { run } = kept()
    expect(run(TIMES.stays - 1, 'take', 'scan')).toBe('take')
    expect(run(3, 'take', 'scan')).toBe('scan')
    expect(run(TIMES.away, 'take', 'scan')).toBe('take')
  })
  test('is learned for good: a kept lore shows it no more', () => {
    const { lore, run } = kept()
    lore.restore({ kinds: [], acts: { land: (RESTS.land ?? TIMES.rests) * TIMES.keys } })
    expect(run(3, 'land')).toBeNull()
  })
  test('of two for one thing both stand there at once, until each is learned; two for two things never', () => {
    const { hints, lore } = kept()
    const pair = (['read', 'leap'] as const).map((act) => ({ ...cue(act), pair: true }))
    const show = (cues: readonly Cue[]): (Act | undefined)[] => {
      for (let t = 0; t < 3; t += 1 / 60) {
        hints.step(1 / 60, { place: 'map', cues: () => cues })
      }
      return [hints.cue?.act, hints.other?.act]
    }
    expect(show(pair)).toEqual(['read', 'leap'])
    expect(show([])).toEqual([undefined, undefined])
    lore.restore({ kinds: [], acts: { read: (RESTS.read ?? 0) * TIMES.keys } })
    expect(show(pair)).toEqual(['leap', undefined])
    lore.restore({ kinds: [], acts: { leap: (RESTS.leap ?? 0) * TIMES.keys } })
    show([])
    expect(show(pair)).toEqual(['read', undefined])
    const single = kept()
    expect(single.run(3, 'read', 'leap')).toBe('read')
    expect(single.hints.other).toBeNull()
  })
  test('of the weld and the way home the weld has the moving picture all along, and home stands beside it as its key', () => {
    const weld: Cue = { act: 'weld', x: 360, y: 200, pair: true }
    const home: Cue = { act: 'aboard', x: 420, y: 250, pair: true, still: true }
    const painted = (cues: readonly Cue[]): { films: Set<Act>; px: Uint32Array } => {
      const hints = new Hints(new Lore(), { mouse: true })
      const films = new Set<Act>()
      for (let t = 0; t < TIMES.stays - 1; t += 1 / 60) {
        hints.step(1 / 60, { cues: () => cues })
        const act = hints.film?.act
        if (act !== undefined) {
          films.add(act)
        }
      }
      const s = new Screen()
      s.size(720, 450, false)
      hints.paint(s)
      return { films, px: s.px32 }
    }
    const [both, alone] = [painted([weld, home]), painted([weld])]
    expect([...both.films]).toEqual(['weld'])
    const atHome = (px: Uint32Array): number[] => Array.from({ length: 30 * 30 }, (_, n) => px[(220 + Math.floor(n / 30)) * 720 + 405 + (n % 30)])
    expect(atHome(both.px)).not.toEqual(atHome(alone.px))
  })
  test('into his ship the keys have a way of their own: to her, and there the hand', () => {
    const drawn = (far: boolean, byMouse = false): number => {
      const hints = new Hints(new Lore(), { mouse: byMouse })
      const by: Cue = { ...cue('aboard'), far, way: 'home' }
      for (let t = 0; t < 10; t += 1 / 60) {
        hints.step(1 / 60, { cues: () => [by] })
      }
      const s = new Screen()
      s.size(720, 450, false)
      hints.paint(s)
      return Bun.hash.crc32(new Uint8Array(s.px32.buffer))
    }
    expect(MANNERS.aboard.keys.key).toBe('e')
    expect(drawn(true)).not.toBe(drawn(false))
    expect(drawn(true, true)).not.toBe(drawn(false, true))
    expect(drawn(false, true)).not.toBe(drawn(false))
  })
  test('every act has a key, a button and a picture, and every word of the line can be drawn', () => {
    for (const { sign } of Object.values(MANNERS)) {
      expect(sign === undefined || sign in SIGNS).toBe(true)
    }
    for (const { word } of Object.values(LINES).flat()) {
      expect([...word].every((c) => c in SMALL)).toBe(true)
      expect(word).not.toContain(' ')
    }
  })
})

const W = 720
const H = 450
const far = { mx: 10, my: 10, seen: true }
const on = (of: keyof typeof PLACES, dx = 0, dy = 0) => ({ mx: W / 2 + PLACES[of] + dx, my: H - SILL.high + SILL.row + dy, seen: true })
const gauges = () => {
  const lore = new Lore()
  const needs = new Needs()
  const answers = new Answers(needs, lore)
  const run = (secs: number, at = far) => {
    for (let t = 0; t < secs; t += 1 / 60) {
      answers.step(1 / 60, at, W, H)
    }
    return answers.answer
  }
  return { lore, needs, answers, run }
}

describe('a gauge', () => {
  test('pointed at says its name and how it stands, and asks where the pilot has found nothing out', () => {
    const { run } = gauges()
    expect(run(0.1, on('air'))).toEqual({ of: 'air', word: 'air', pictures: ['wilted', 'from', 'scan'] })
    expect(run(0.1, on('fuel'))).toEqual({ of: 'fuel', word: 'fuel', pictures: ['flask', 'from', 'scan'] })
    expect(run(0.1, on('clock'))?.word).toBe('time')
    expect(run(0.1)).toBeNull()
  })
  test('tells what helps once it was scanned or done', () => {
    const { lore, run } = gauges()
    lore.note('sky', 'water')
    expect(run(0.1, on('air'))?.pictures).toEqual(['wilted', 'from', 'drop'])
    lore.did('weld')
    expect(run(0.1, on('hull'))?.pictures.at(-1)).toBe('plate')
    expect(helpsOf(lore, 'fuel')).toEqual([])
  })
  test('the little ship names the part that is pointed at, and is whole when all are', () => {
    const { needs, run } = gauges()
    expect(run(0.1, on('hull', 0, 6))?.word).toBe('engine')
    expect(run(0.1, on('hull', 6 * needs.side, 3))?.word).toBe('fin')
    expect(run(0.1, on('hull', 0, -5))?.word).toBe('window')
    PARTS.forEach((k) => (needs.parts[k] = 1))
    expect(run(0.1, on('hull'))).toEqual({ of: 'hull', word: 'hull', pictures: ['well'] })
  })
  test('low for the first time speaks up once, and once more when the pilot has found what helps', () => {
    const { lore, answers, run } = gauges()
    lore.did('hull/low')
    expect(run(4)?.of).toBe('air')
    expect(answers.calls).toBe('air')
    expect(run(30)).toBeNull()
    lore.note('ground', 'water')
    expect(run(1)?.pictures).toEqual(['wilted', 'from', 'drop'])
    expect(run(30)).toBeNull()
  })
  test('every picture is a whole block of cells', () => {
    for (const { rows } of Object.values(PICTURES)) {
      expect(new Set(rows.map((r) => r.length)).size).toBe(1)
    }
  })
})

describe('a hint near someone', () => {
  const room = { w: 720, h: 450 }
  const box = { w: 60, h: 36 }
  const him: Body = { x: 300, y: 200, half: 8, high: 27 }
  const other: Body = { x: 316, y: 200, half: 6, high: 17 }
  const hides = (at: { x: number; y: number }, k: Body): boolean => at.x < k.x + k.half && at.x + box.w > k.x - k.half && at.y < k.y && at.y + box.h > k.y - k.high

  test('covers neither him nor the one he deals with, wherever it is about to stand, at the edges of the picture too', () => {
    for (const [dx, dy] of [[0, 0], [380, 0], [-290, 0], [0, -170], [0, 240], [-290, -170], [395, 240]]) {
      const bodies = [him, other].map((k) => ({ ...k, x: k.x + dx, y: k.y + dy }))
      for (let x = 0; x <= room.w - box.w; x += 7) {
        for (let y = 0; y <= room.h - box.h; y += 7) {
          const at = clearOfAll(room, { x, y, ...box }, bodies)
          expect(bodies.some((k) => hides(at, k))).toBe(false)
          expect(at.x >= 0 && at.y >= 0 && at.x + box.w <= room.w && at.y + box.h <= room.h).toBe(true)
        }
      }
    }
  })

  test('is drawn beside him', () => {
    const p = new Screen()
    p.size(720, 450, false)
    const seen = (clear: Body[]): number => {
      p.px.fill(0)
      paintHint(p, { act: 'take', x: him.x, y: 40, clear }, MANNERS.give.mouse, 'hammer', 1, 0)
      let n = 0
      for (let y = 20; y < 47; y++) {
        for (let x = him.x - 8; x < him.x + 8; x++) {
          n += p.px[(y * 720 + x) * 4] > 0 ? 1 : 0
        }
      }
      return n
    }
    expect(seen([])).toBeGreaterThan(50)
    expect(seen([{ ...him, y: 47 }])).toBe(0)
  })

  test('about water rests for good once he has lifted some', () => {
    const { hints, run } = kept()
    expect(run(1.5, 'scoop')).toBe('scoop')
    hints.did('scoop')
    const seen = Array.from({ length: 60 }, () => run(1, 'scoop')).filter((k) => k !== null)
    expect(seen).toEqual([])
  })
})
