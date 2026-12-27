import { describe, expect, test } from 'bun:test'
import type { Act, Cue, Spot, Toward } from '../src/story/hints/cue'
import { GROUND_CUE } from '../src/story/hints/hints.constants'
import { Hints } from '../src/story/hints/hints'
import { signOf } from '../src/story/hints/manner'
import { FAR, KEY, QUIET, ROAD } from '../src/story/hints/road/road.constants'
import { Lore } from '../src/story/lore/lore'
import { apart } from '../src/story/village/lay/lie'
import { landed } from './helpers/hintsRig'

const DT = 0.05
const BRISK = 55
const far = (toward: Toward = 'd', act: Act = 'set'): Cue => ({ act, x: 100, y: 100, far: true, toward })

/* One who knows it all, somewhere on a wide ground: which key stands there after each stretch, and for what share of it any did. */
const walker = () => {
  const lore = new Lore()
  ROAD.forEach(({ act }) => Array.from({ length: 9 }, () => lore.did(act)))
  const hints = new Hints(lore, { mouse: false })
  const at = { x: 0, y: 0 }
  let [quiet, most] = [0, 0]
  const go = (seconds: number, by: Spot, cues: readonly Cue[] = [far()]): number => {
    let shown = 0
    for (let k = 0; k < Math.round(seconds / DT); k++) {
      at.x += by.x * DT
      at.y += by.y * DT
      hints.step(DT, { place: 'foot', cues: () => cues, talk: { busy: false, wants: false, tipped: () => undefined, stands: { ...at } } })
      shown += hints.cue === null ? 0 : DT
      quiet = hints.cue === null ? quiet + DT : 0
      most = Math.max(most, quiet)
    }
    return shown / seconds
  }
  return { hints, go, now: () => hints.cue?.act ?? null, silent: () => most }
}
const STILL = { x: 0, y: 0 }

describe('the key that leads from far off', () => {
  test('never shows itself to one who walks on purpose, for two minutes, with short stops too', () => {
    const { go } = walker()
    for (let t = 0; t < 120; t += 20) {
      expect(go(13, { x: t % 40 === 0 ? BRISK : -BRISK, y: 0 })).toBe(0)
      expect(go(FAR.after - 2, STILL)).toBe(0)
    }
  })

  test('comes to one who stands, or runs against a wall, stays a few seconds, and comes again before long', () => {
    for (const by of [STILL, { x: 1.2, y: 0 }]) {
      const { go, now, silent } = walker()
      expect(go(FAR.after - 0.5, by)).toBe(0)
      go(1, by)
      expect(now()).toBe('set')
      go(FAR.stays + 0.5, by)
      expect(now()).toBeNull()
      const share = go(240, by)
      expect(share).toBeLessThan(0.4)
      expect(silent()).toBeLessThan(20)
    }
  })

  test('comes to one who walks to and fro in a small place', () => {
    for (const wide of [12, 30, 50]) {
      const { go } = walker()
      let shown = 0
      for (let t = 0, way = 1; t < 20; t += wide / BRISK, way = -way) {
        shown += go(wide / BRISK, { x: way * BRISK, y: 0 })
      }
      expect(shown).toBeGreaterThan(0)
    }
  })

  test('goes as soon as he goes its way, not where he goes another', () => {
    const shows = (by: Spot): number => {
      const { go, now } = walker()
      go(FAR.after + 0.5, STILL)
      expect(now()).toBe('set')
      return go(FAR.stays - 1, by) * (FAR.stays - 1)
    }
    expect(shows({ x: BRISK, y: 0 })).toBeLessThan(1)
    expect(shows({ x: -BRISK, y: 0 })).toBeGreaterThan(4)
  })

  test('rests longer each time for one who only stops now and then, and begins anew with what is new', () => {
    const { go, now, hints } = walker()
    /* Three seconds of walking, nine of standing, and so on: when does it begin? */
    const begins: number[] = []
    for (let t = 0, stood = false; t < 720; t += DT) {
      go(DT, t % 12 < 3 ? { x: BRISK, y: 0 } : STILL)
      const stands = now() !== null
      if (stands && !stood) {
        begins.push(t)
      }
      stood = stands
    }
    const gaps = begins.slice(1).map((t, k) => t - begins[k])
    expect(gaps[1]).toBeGreaterThan(gaps[0])
    expect(Math.max(...gaps)).toBeLessThan(FAR.most + FAR.stays + 2 * 12)
    go(3, { x: BRISK, y: 0 })
    hints.did('set')
    go(FAR.after + 0.5, STILL)
    expect(now()).toBe('set')
  })

  test('gives way to a key that does something where he stands, whichever came first and wherever it is told', () => {
    const near: Cue = { act: 'take', x: 60, y: 90 }
    for (const cues of [[far(), near], [near, far()]]) {
      const { go, now } = walker()
      go(KEY.back + 1, STILL, cues)
      expect(now()).toBe('take')
      expect(go(40, STILL, cues)).toBeCloseTo(1)
      expect(now()).toBe('take')
    }
    const unknown = new Hints(new Lore(), { mouse: false })
    for (let t = 0; t < QUIET.place + 30; t += DT) {
      unknown.step(DT, { place: 'foot', cues: () => [{ ...far(), still: true }, { ...near, still: true }] })
    }
    expect(unknown.cue?.act).toBe('take')
  })
})

test('the nearest iron lies where no way leads: he is led to the next, and to the first again once there is a way', () => {
  const { scene, stand, draw, cue, bench, hands, go } = landed()
  const { ship, ports: { needs } } = scene
  needs.parts.fins = 0.3
  const him = { col: ship.col + 110, row: ship.row + 30 }
  const [shut, open] = [{ col: him.col + 85, row: him.row }, { col: him.col - 110, row: him.row + 30 }]
  const walls = { up: true }
  draw(undefined, ({ col, row }) => walls.up && Math.abs(apart({ col, row }, shut) - 55) < 10)
  const lie = (...all: { col: number; row: number }[]): void => {
    bench.yard.things.splice(0, 9, ...all.map((k) => ({ kind: 'iron', ...k, air: null }) as never))
    hands.nearby.clear()
  }
  lie(shut)
  stand(him)
  expect(cue('take')).toBeUndefined()
  lie(shut, open)
  stand(him)
  const led = cue('take')
  expect([led?.far, led?.asked, led?.x]).toEqual([true, true, scene.here.x(open.col)])
  walls.up = false
  scene.afoot.floor.forget()
  go(2)
  stand({ col: him.col, row: him.row + GROUND_CUE.anew })
  stand(him)
  expect(cue('take')?.x).toBe(scene.here.x(shut.col))
})

describe('the line on the ground', () => {
  test('has its hook beside F, in the line of keys and on the page of all keys', () => {
    expect([signOf({ chosen: 'line', reel: { full: 1, clicks: 0 } }), signOf({ chosen: 'glove' }), signOf({ chosen: null })]).toEqual(['hook', 'wave', 'spark'])
  })

  const hung = () => {
    const rig = landed()
    const { scene, cues, stand } = rig
    const line = { ringed: { is: 'fast', col: 0, row: 0, up: 0 } as object | null }
    Object.defineProperty(scene.works.line, 'ringed', { get: () => line.ringed })
    rig.hands.gear.wear('line', 'belt1')
    rig.go(0.1)
    stand({ col: scene.ship.col + 110, row: scene.ship.row + 60 })
    const acts = (): Act[] => cues.cues().map((k) => k.act)
    /* What stands before one who can walk, take, set and weld, and has never been to a station. */
    const told = (seconds: number): [Act, boolean][] => {
      const lore = new Lore()
      lore.restore({ kinds: [], acts: { go: 1, land: 1, walk: 1, take: 2, set: 1, weld: 1, rise: 1, scan: 1 } })
      const hints = new Hints(lore, { mouse: false })
      const seen: [Act, boolean][] = []
      for (let t = 0; t < seconds; t += DT) {
        cues.step(DT)
        const now = cues.cues()
        hints.step(DT, { place: 'foot', cues: () => now })
        const { cue, film } = hints
        if (cue !== null && (seen.at(-1)?.[0] !== cue.act || seen.at(-1)?.[1] !== (film !== null))) {
          seen.push([cue.act, film !== null])
        }
      }
      return seen
    }
    return { ...rig, line, acts, told }
  }

  test('is told with its picture as soon as a hold is ringed, though he was never at a station', () => {
    const { told, line } = hung()
    expect(told(QUIET.place + 2).at(-1)).toEqual(['line', true])
    line.ringed = null
    expect(told(QUIET.place + 2)).toEqual([])
  })

  test('says nothing where E lifts what lies by him or takes him aboard, nor with his arms full', () => {
    const { acts, told, stand, hands, lay, bears, pilot, go } = hung()
    expect(acts()).toContain('line')
    stand(hands.spots.stand('hatch'))
    go(0.1)
    expect(acts()).toContain('aboard')
    expect(acts()).not.toContain('line')
    expect(told(QUIET.place + 6).map(([act]) => act)).toEqual(['aboard'])
    lay({ col: pilot.col + 60, row: pilot.row + 40 })
    stand({ col: pilot.col + 60, row: pilot.row + 42 })
    go(0.1)
    expect(hands.nearby.thing).not.toBeNull()
    expect(acts()).toContain('take')
    expect(acts()).not.toContain('line')
    bears('iron')
    expect(acts()).not.toContain('line')
  })
})
