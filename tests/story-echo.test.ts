import { describe, expect, test } from 'bun:test'
import type { Heard } from '../src/story/flight/input'
import { Needs, type Part } from '../src/story/flight/needs'
import { PARTS } from '../src/story/flight/ship.constants'
import { ANSWER } from '../src/story/dash/answer/answer.constants'
import { wantOf } from '../src/story/dash/answer/want'
import { answerOf } from '../src/story/dash/answer/answers'
import type { Lore } from '../src/story/lore/lore'
import { Seam } from '../src/story/hands/weld/seam'
import type { Cue, Place, Tells } from '../src/story/hints/cue'
import { does, Echo } from '../src/story/hints/echo/echo'
import { ECHO } from '../src/story/hints/echo/echo.constants'
import { LINES } from '../src/story/hints/hints.constants'
import { pinned } from '../src/story/hints/placing'
import { Here } from '../src/story/land/here'
import { Near } from '../src/story/land/near/near'
import { landed } from './helpers/hintsRig'

const DT = 1 / 60

/* An echo over a scene that holds only the scanner's key. */
function heardIn(place: Place, times = 0, calm = false) {
  const told: Heard[] = []
  const cue: Cue = { act: 'scan', x: 200, y: 200 }
  const scene = { place, cues: () => [], holds: (code: string) => (code === 'KeyQ' ? cue : null) } as unknown as Tells
  const echo = new Echo({ times: () => times }, { px: 90, py: 70, heard: () => told.splice(0), down: () => 0 }, calm)
  const run = (s: number): void => {
    for (let t = 0; t < s; t += DT) {
      echo.step(DT, scene)
    }
  }
  const tap = (code: string, short = true): void => {
    told.push({ code, up: false, tap: false }, { code, up: true, tap: short })
    run(DT)
  }
  return { echo, scene: scene as unknown as { place: Place; holds: (code: string) => Cue | null; pin?: Tells['pin'] }, run, tap }
}

describe('a pressed key', () => {
  test('is lit at once, and goes out again', () => {
    const { echo, run, tap } = heardIn('foot')
    tap('KeyE')
    expect([...echo.lit]).toEqual(['e'])
    run(1)
    expect(echo.lit.size).toBe(0)
  })
  test('that has to be held is shown being held after a tap, not after a hold', () => {
    const { echo, run, tap } = heardIn('foot')
    tap('KeyQ', false)
    expect(echo.cue).toBeNull()
    tap('KeyQ')
    run(0.2)
    expect(echo.cue?.act).toBe('scan')
    expect(echo.takes).toBeGreaterThan(0.8)
    run(ECHO.hold + 1)
    expect(echo.cue).toBeNull()
  })
  test('is not explained to one who did it often', () => {
    const { echo, tap } = heardIn('foot', ECHO.knows)
    tap('KeyQ')
    expect(echo.cue).toBeNull()
  })
  test('that does nothing here shakes, and one that does something does not', () => {
    const { echo, run, tap } = heardIn('gaze')
    tap('KeyE')
    expect(echo.nay).toBe('e')
    run(1)
    expect(echo.nay).toBeNull()
    const there = heardIn('foot')
    there.tap('KeyE')
    expect(there.echo.nay).toBeNull()
  })
})

/* What each place acts on of the keys that are refused aloud; from the scene that reads them. */
const ACTS: Record<Place, readonly string[]> = {
  none: ['e', 'q', 'i', 'm', 'space', 'shift'], waits: ['e', 'q', 'i', 'm', 'space', 'shift'], asleep: ['e', 'q', 'i', 'm', 'space', 'shift'],
  drift: ['space', 'shift'], cold: ['space', 'shift'], fly: ['q', 'i', 'm', 'space', 'shift'], over: ['e', 'q', 'i', 'm', 'space', 'shift'], by: ['e', 'q', 'i', 'm', 'space', 'shift'],
  down: ['m', 'shift'], low: ['q', 'i', 'm', 'space', 'shift'], foot: ['e', 'q', 'i', 'm'], sprung: ['e', 'q', 'i', 'm', 'space'], rides: ['e', 'q', 'i', 'm', 'space'], aboard: ['e', 'i', 'm', 'space', 'shift'],
  whole: ['i', 'm', 'space', 'shift'], map: ['q', 'm', 'space'], stars: ['q', 'm'], gaze: ['m'], held: ['e', 'q', 'i', 'm', 'shift'], hull: ['e', 'space'], mast: ['e', 'space'], drawn: [],
}

test('each place shakes exactly the keys that nothing reads there', () => {
  const doers = ['e', 'q', 'i', 'm', 'space', 'shift'] as const
  for (const [place, acts] of Object.entries(ACTS)) {
    expect([place, doers.filter((key) => does(place as Place, key))]).toEqual([place, doers.filter((key) => acts.includes(key))])
  }
})

describe('the ring of a click', () => {
  test('opens where the pointer is in the picture, and for calm eyes does not grow', () => {
    for (const calm of [false, true]) {
      const { echo, run, tap } = heardIn('foot', 0, calm)
      tap('Left')
      const [first] = echo.marks
      expect([first.x, first.y]).toEqual([90, 70])
      run(ECHO.ring / 2)
      expect(echo.marks[0].f > first.f).toBe(!calm)
      run(ECHO.ring)
      expect(echo.marks).toEqual([])
    }
  })
  test('stays on the ground it was made on while the view comes nearer and moves', () => {
    const near = new Near()
    const here = new Here()
    Object.assign(near, { z: 3, fx: 40, fy: 30 })
    Object.assign(here.view, { cx: 100, cy: 80, sx: 120, sy: 70 })
    const at = pinned(near, here, 300, 150)
    expect(at()).toEqual({ x: 300, y: 150 })
    here.view.cx += 4
    near.fx += 2
    expect(at()).toEqual({ x: 300 - (4 + 2) * 3, y: 150 })
    near.z = 4
    expect(at().x).toBe((300 / 3 - 4 - 2) * 4)
  })
})

describe('a key refused', () => {
  test('shakes, but not for calm eyes', () => {
    for (const calm of [false, true]) {
      const { echo, run, tap } = heardIn('gaze', 0, calm)
      tap('KeyE')
      const seen = new Set<number>()
      for (let k = 0; k < 20; k++) {
        run(DT)
        seen.add(echo.shaken)
      }
      expect([echo.nay, seen.size > 1]).toEqual(['e', !calm])
    }
  })
})

describe('the drawn hold', () => {
  const shown = () => {
    const rig = heardIn('foot')
    rig.tap('KeyQ')
    rig.run(0.2)
    return rig
  }
  test('moves with its thing', () => {
    const { echo, scene, run } = shown()
    scene.holds = () => ({ act: 'scan', x: 240, y: 180 })
    run(DT)
    expect([echo.cue?.x, echo.cue?.y]).toEqual([240, 180])
  })
  test('ends at once when the place changes, or its thing is gone', () => {
    const left = shown()
    left.scene.place = 'low'
    left.run(DT)
    expect([left.echo.cue, left.echo.takes]).toEqual([null, 0])
    const gone = shown()
    gone.scene.holds = () => null
    gone.run(DT)
    expect(gone.echo.cue).toBeNull()
  })
  test('ends at once over another scene', () => {
    const { echo } = shown()
    echo.step(DT, { place: 'foot', holds: () => ({ act: 'scan', x: 1, y: 1 }) })
    expect(echo.cue).toBeNull()
  })
})

describe('on a ground', () => {
  test('a tap of the scanner is answered over him, and aboard one of the sleep over her', () => {
    const { cues, scene, input } = landed()
    expect(cues.holds('KeyQ')?.act).toBe('scan')
    expect(cues.holds('Space')).toBeNull()
    Object.assign(scene, { phase: 'aboard' })
    expect(cues.holds('Space')?.act).toBe('sleep')
    Object.assign(input, { mx: scene.here.x(scene.ship.col), my: scene.here.y(scene.ship.row, scene.ship.col) - 6 })
    expect(cues.holds('Left')?.act).toBe('sleep')
    Object.assign(input, { mx: 5, my: 5 })
    expect(cues.holds('Left')).toBeNull()
  })
  test('the line of keys stays through each phase between the ground and the sky', () => {
    const { cues, scene } = landed()
    for (const phase of ['down', 'low', 'set', 'foot', 'in', 'aboard', 'up', 'hop'] as const) {
      Object.assign(scene, { phase })
      expect([phase, LINES[cues.place].length > 0]).toEqual([phase, true])
    }
  })
  test('with a part set and not welded, from behind her too, only the welding is told of', () => {
    const { cue, cues, scene, hands, stand } = landed()
    hands.spots.seams.push(new Seam('engine', { kind: 'iron', shape: 2, id: -1 }))
    for (const [x, y] of [[0, -20], [0, 40], [34, 2], [-34, 2], [6, -60]]) {
      stand({ col: scene.ship.col + x, row: scene.ship.row + y })
      cue('weld')
      const now = cues.cues()
      expect([x, y, ...now.map((k) => k.act)]).toEqual([x, y, 'weld'])
    }
  })
})

describe('what she wants most', () => {
  test('is the lower of air and fuel, then her worst part, then nothing', () => {
    const needs = new Needs()
    Object.assign(needs, { air: 0.2, fuel: 0.1 })
    expect(wantOf(needs)).toEqual({ of: 'fuel', part: null })
    needs.air = 0.05
    expect(wantOf(needs)?.of).toBe('air')
    Object.assign(needs, { air: ANSWER.low + 0.1, fuel: 1 })
    expect(wantOf(needs)).toEqual({ of: 'hull', part: 'engine' })
    PARTS.forEach((k) => (needs.parts[k] = 1))
    expect(wantOf(needs)).toBeNull()
  })
  test('is the welding where a plate is set and its seam open', () => {
    const needs = new Needs()
    Object.assign(needs, { air: 1, fuel: 1 })
    Object.assign(needs.parts, { engine: 0.2, fins: 0.6 })
    const lore = { knows: () => true, times: () => 1 } as unknown as Lore
    const shows = (set: readonly Part[]): readonly string[] => {
      const want = wantOf(needs, { set })
      return want === null ? [] : answerOf(needs, lore, want.of, want.part, want.weld).pictures
    }
    expect(shows([])).toEqual(['sputter', 'from', 'plate'])
    expect(shows(['fins'])).toEqual(['bend', 'from', 'weld'])
    needs.parts.fins = 1
    expect(shows(['fins'])).toEqual(['sputter', 'from', 'plate'])
    needs.air = 0.1
    expect(wantOf(needs, { set: ['engine'] })?.of).toBe('air')
  })
  test('is silent where what helps it is in his hands', () => {
    const needs = new Needs()
    Object.assign(needs, { air: 0.2, fuel: 0.1 })
    expect(wantOf(needs, { bears: 'water' })).toBeNull()
    expect(wantOf(needs, { bears: 'green' })?.of).toBe('fuel')
    expect(wantOf(needs, { bears: 'iron' })?.of).toBe('fuel')
    Object.assign(needs, { air: 1, fuel: 1 })
    expect(wantOf(needs, { bears: 'iron' })).toBeNull()
    expect(wantOf(needs)?.of).toBe('hull')
  })
})
