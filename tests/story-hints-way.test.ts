import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { PARTS } from '../src/story/flight/ship.constants'
import type { Goal } from '../src/story/hands/hullSpots'
import { Seam } from '../src/story/hands/weld/seam'
import type { Act, Cue } from '../src/story/hints/cue'
import { FILMS } from '../src/story/hints/film/films'
import { Hints } from '../src/story/hints/hints'
import { FORE } from '../src/story/land/ground/ground.constants'
import { Lore } from '../src/story/lore/lore'
import { HullCues } from '../src/story/station/hullCues'
import { landed } from './helpers/hintsRig'
import { onFoot } from './helpers/stationRig'

describe('the key that is lit', () => {
  test('brings him near his ship from wherever he stands, and there the key of the hand takes him up her ladder', () => {
    const { scene, stand, follow, go, cue, input } = landed()
    const lost: string[] = []
    for (let k = 0; k < 12; k++) {
      const way = (k / 12) * Math.PI * 2
      stand({ col: scene.ship.col + Math.cos(way) * 100, row: scene.ship.row + Math.sin(way) * 100 * FORE })
      const lit = follow('aboard', 12)
      const near = cue('aboard')?.far === false
      const fresh = Reflect.get(input, 'fresh') as Set<string>
      fresh.add('KeyE')
      go(9, () => scene.phase !== 'foot')
      if (!near || scene.phase === 'foot' || lit.length > 4) {
        lost.push(`${k} ${lit}`)
      }
      go(3, () => scene.phase === 'aboard')
      scene.afoot.out()
      Object.assign(scene, { phase: 'foot' })
    }
    expect(lost).toEqual([])
  })

  test('leads to a thing on every side of him', () => {
    const { lay, pilot, stand, scene, cue, draw } = landed()
    draw()
    stand({ col: scene.ship.col, row: scene.ship.row + 70 })
    const to = (col: number, row: number) => {
      lay({ col: pilot.col + col, row: pilot.row + row })
      return cue('take')?.toward
    }
    expect([to(60, 5), to(-60, 5), to(5, 50), to(5, -40)]).toEqual(['d', 'a', 's', 'w'])
  })

  test('leads to a thing and to his ship on a station', () => {
    const { scene } = onFoot()
    for (const side of [-1, 1]) {
      scene.walker.put(scene.plan.dock.x + side * 50, -13)
      const cue = new HullCues(scene).all().find((k) => k.act === 'aboard')
      expect([cue?.far, cue?.toward]).toEqual([true, side < 0 ? 'd' : 'a'])
    }
  })

  test('is the one the film shows, and the film goes that way; by the mouse it does not turn', () => {
    const paint = (toward: Cue['toward'], byMouse: boolean): number => {
      const s = new Screen()
      s.size(720, 450, false)
      const hints = new Hints(new Lore(), { byMouse })
      for (let t = 0; t < 1.6; t += 1 / 30) {
        hints.step(1 / 30, { place: 'foot', cues: () => [{ act: 'take', x: 300, y: 250, far: true, toward }] })
        hints.paint(s)
      }
      return Bun.hash.crc32(new Uint8Array(s.px32.buffer))
    }
    const all = ['w', 'a', 's', 'd'] as const
    expect(new Set(all.map((k) => paint(k, false))).size).toBe(4)
    expect(new Set(all.map((k) => paint(k, true))).size).toBe(1)
    for (const name of ['near', 'beside', 'bear', 'bring', 'quench', 'over'] as const) {
      expect(all.map((k) => FILMS[name].only?.(0.3, k))).toEqual([...all])
    }
    expect(all.map((k) => FILMS.home.only?.(0.3, k))).toEqual([...all])
    expect(FILMS.home.only?.(0.6, 'a')).toBe('w')
  })
})

describe('what he bears', () => {
  test('is first brought to her, and the key is shown only where it puts it into its place', () => {
    const { scene, bears, stand, cue, hands } = landed()
    const { needs } = scene.ports
    PARTS.forEach((k) => (needs.parts[k] = 1))
    const shown = (act: Act, goal: Goal): void => {
      stand({ col: scene.ship.col + 70, row: scene.ship.row + 50 })
      expect(hands.fits).toBeNull()
      expect([goal, cue(act)?.far, cue(act)?.way]).toEqual([goal, true, 'bear'])
      stand(hands.spots.stand(goal))
      expect([goal, hands.fits, cue(act)?.far]).toEqual([goal, goal, false])
    }
    bears('water')
    shown('stow', 'hatch')
    hands.held.empty()
    bears('iron')
    for (const part of PARTS) {
      needs.parts[part] = 0.2
      shown('set', part)
      needs.parts[part] = 1
    }
  })

  test('goes into the hurt part at the end of the way there, however she lies and wherever he comes from', () => {
    const { scene, bears, stand, cue, draw, follow, hands, pilot } = landed()
    draw()
    const { needs } = scene.ports
    const lost: string[] = []
    for (const [part, headings] of [['legs', [0, 3.6, 3.8, 4, 4.2]], ['engine', [1.4, 1.6, 1.8]]] as const) {
      PARTS.forEach((k) => (needs.parts[k] = k === part ? 0.2 : 1))
      for (const heading of headings) {
        scene.ship.heading = heading
        for (const w of [0, 1, 2, 3, 4, 5]) {
          stand({ col: scene.ship.col + Math.cos(w * Math.PI / 3) * 70, row: scene.ship.row + Math.sin(w * Math.PI / 3) * 70 * FORE })
          bears('iron')
          follow('set', 12)
          if (cue('set')?.far !== false || hands.fits !== part) {
            lost.push(`${part} ${heading} ${w}: ${hands.fits} ${Math.round(pilot.col - scene.ship.col)}`)
          }
        }
      }
    }
    expect(lost).toEqual([])
  })

  test('is first brought to someone, and the key is shown only before him', () => {
    const { scene, bears, stand, cue, pilot, draw } = landed()
    draw()
    const { folk } = scene.villages
    stand({ col: scene.ship.col - 100, row: scene.ship.row + 60 })
    const who = { col: pilot.col - 80, row: pilot.row, hidden: false }
    Object.defineProperty(folk, 'all', { value: [who] })
    folk.wouldTake = () => ({ at: who, near: 30, role: 'carrier' })
    bears('water')
    expect([cue('give')?.far, cue('give')?.way, cue('give')?.toward, cue('give')?.makes]).toEqual([true, 'bring', 'a', 'carrier'])
    who.col = pilot.col - 25
    expect(cue('give')?.far).toBe(false)
  })

  test('has no hint where it would make nothing of the one who waits, nor where the key would put it into her', () => {
    const { scene, bears, stand, cue, hands, pilot, draw } = landed()
    draw()
    const { folk } = scene.villages
    stand({ col: scene.ship.col - 100, row: scene.ship.row + 60 })
    const at = { col: pilot.col - 20, row: pilot.row }
    bears('iron')
    folk.waits = () => ({ at, near: 60, role: 'smith' })
    expect(cue('give')?.makes).toBe('smith')
    folk.waits = () => ({ at, near: 60, role: null })
    expect(cue('give')).toBeUndefined()
    stand(hands.spots.stand('hatch'))
    folk.waits = () => ({ at: pilot, near: 60, role: 'smith' })
    expect(hands.fits).not.toBeNull()
    expect(cue('give')).toBeUndefined()
  })
})

test('a flame that rests on what is closed already: the way on along the seam is shown, and not while it melts', () => {
  const { scene, hands, input, stand, go, cues } = landed()
  hands.spots.seams.push(new Seam('engine', { kind: 'iron', shape: 2, id: -1 }))
  stand({ col: scene.ship.col, row: scene.ship.row + 24 })
  const keys = Reflect.get(input, 'keys') as Set<string>
  const fresh = Reflect.get(input, 'fresh') as Set<string>
  keys.add('KeyE')
  fresh.add('KeyE')
  const seen: string[] = []
  go(5, () => {
    const now = hands.torch.flame === null ? 'none' : `${hands.torch.flame.hot} ${cues.cues().map((k) => k.act).join()}`
    if (seen.at(-1) !== now) {
      seen.push(now)
    }
    return false
  })
  expect(seen).toContain('true ')
  expect(seen.at(-1)).toBe('false weld')
})
