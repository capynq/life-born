import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { PARTS } from '../src/story/flight/ship.constants'
import type { Goal } from '../src/story/hands/hullSpots'
import { Seam } from '../src/story/hands/weld/seam'
import type { Act, Cue } from '../src/story/hints/cue'
import { FILMS } from '../src/story/hints/film/films'
import { Hints } from '../src/story/hints/hints'
import { FORE, WET } from '../src/story/land/ground/ground.constants'
import { BOARDS } from '../src/story/hands/hands.constants'
import { apart } from '../src/story/village/lay/lie'
import { Lore } from '../src/story/lore/lore'
import { HullCues } from '../src/story/station/hullCues'
import { landed } from './helpers/hintsRig'
import { quietNews } from './helpers/storyGround'
import { onFoot } from './helpers/stationRig'

describe('the key that is lit', () => {
  test('brings him near his ship from wherever he stands, and there the key of the hand takes him up her ladder', () => {
    const { scene, stand, follow, go, cue, input } = landed()
    const lost: string[] = []
    let stood = 0
    for (let k = 0; k < 12; k++) {
      const way = (k / 12) * Math.PI * 2
      const at = { col: scene.ship.col + Math.cos(way) * 100, row: scene.ship.row + Math.sin(way) * 100 * FORE }
      if (scene.here.wet(at.col, at.row) >= WET.deep) {
        continue
      }
      stood++
      stand(at)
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
    expect(stood).toBeGreaterThan(8)
  })

  test('is the hand\'s key by the foot of her ladder alone: round about her it is a walking key, and E takes him nowhere', () => {
    const { scene, stand, go, cue, hands, input, draw, pilot } = landed()
    draw()
    const foot = hands.spots.stand('hatch')
    const wrong: string[] = []
    for (const far of [8, 24, 40, 70, 120]) {
      /* Between the ladder and her hull nobody can stand. */
      for (let k = 0; k < (far < BOARDS ? 5 : 8); k++) {
        const way = (k / 8) * Math.PI * 2
        stand({ col: foot.col + Math.cos(way) * far, row: foot.row + Math.sin(way) * far })
        const told = cue('aboard')
        const near = apart(pilot, foot) <= BOARDS
        const fresh = Reflect.get(input, 'fresh') as Set<string>
        fresh.add('KeyE')
        go(1.5, () => scene.phase !== 'foot' || hands.homeward)
        const went = scene.phase !== 'foot' || hands.homeward
        if ((told !== undefined && (told.far === near || (told.toward === undefined) !== near)) || went !== near) {
          wrong.push(`${far} ${k} near ${near} went ${went} far ${told?.far} ${told?.toward}`)
        }
        go(9, () => scene.phase === (went ? 'aboard' : 'foot'))
        if (scene.phase !== 'foot') {
          scene.afoot.out()
          Object.assign(scene, { phase: 'foot' })
        }
        hands.homeward = false
      }
    }
    expect(wrong).toEqual([])
  })

  test('leads him home from anywhere once the world is no more, with what he bears first to her, and off it when she hangs low', () => {
    const { scene, says, stand, go, cues, cue, draw, bears, hands, input, follow } = landed()
    draw()
    says.news = quietNews({ prep: null })
    stand({ col: scene.ship.col + 260, row: scene.ship.row + 60 })
    go(0.2)
    expect(cue('aboard')).toMatchObject({ need: 'now', far: true, toward: 'a' })
    expect(cues.cues().map((k) => k.act)).toEqual(['aboard'])
    bears('iron')
    expect(cues.cues().map(({ act, need }) => [act, need])).toEqual([['set', 'now']])
    hands.held.item = null
    follow('aboard', 30)
    expect(cue('aboard')).toMatchObject({ need: 'now', far: false })
    ;(Reflect.get(input, 'fresh') as Set<string>).add('KeyE')
    go(9, () => scene.phase !== 'foot')
    expect(scene.phase).toBe('in')
    Object.assign(scene, { phase: 'low' })
    expect(cues.cues().map(({ act, need }) => [act, need])).toEqual([['rise', 'now']])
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

  test('is the one the film shows, and the film goes that way, with the mouse on too', () => {
    const paint = (toward: Cue['toward'], byMouse: boolean): number => {
      const s = new Screen()
      s.size(720, 450, false)
      const lore = new Lore()
      lore.restore({ kinds: [], acts: { go: 1, land: 1, walk: 1 } })
      const hints = new Hints(lore, { mouse: byMouse })
      for (let t = 0; t < 4; t += 1 / 30) {
        hints.step(1 / 30, { place: 'foot', cues: () => [{ act: 'take', x: 300, y: 250, far: true, toward }] })
        hints.paint(s)
      }
      return Bun.hash.crc32(new Uint8Array(s.px32.buffer))
    }
    const all = ['w', 'a', 's', 'd'] as const
    expect(new Set(all.map((k) => paint(k, false))).size).toBe(4)
    expect(new Set(all.map((k) => paint(k, true))).size).toBe(4)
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

test('a flame that burns on her has no hint: it runs along the seam by itself till it is closed', () => {
  const { scene, hands, input, stand, go, cues } = landed()
  hands.spots.seams.push(new Seam('engine', { kind: 'iron', shape: 2, id: -1 }))
  stand({ col: scene.ship.col, row: scene.ship.row + 24 })
  const keys = Reflect.get(input, 'keys') as Set<string>
  const fresh = Reflect.get(input, 'fresh') as Set<string>
  keys.add('KeyF')
  fresh.add('KeyF')
  const seen: string[] = []
  go(5, () => {
    const now = hands.torch.flame === null ? 'none' : `${hands.torch.flame.hot} ${cues.cues().map((k) => k.act).join()}`
    if (seen.at(-1) !== now) {
      seen.push(now)
    }
    return false
  })
  expect(seen).toContain('true ')
  expect(seen.filter((k) => k.includes('weld'))).toEqual([])
  expect(hands.spots.seams.every((k) => k.left === 0)).toBe(true)
})

test('the moving picture is gone before the small key of the same deed comes, and never lies under it', () => {
  const hints = new Hints(new Lore(), { mouse: false })
  const drawn: string[] = []
  Object.assign(Reflect.get(hints, 'reel') as object, { paint: () => void drawn.push('film') })
  Object.assign(hints, { one: () => void drawn.push('key'), cue: { act: 'take', x: 200, y: 200 } })
  Reflect.get(hints, 'share').put(1)
  const seen = new Set<string>()
  const s = new Screen()
  s.size(400, 300, false)
  for (let x = 0; x <= 1; x += 0.05) {
    Reflect.get(hints, 'moves').put(x)
    drawn.length = 0
    hints.paint(s)
    seen.add(drawn.join(' '))
  }
  expect([...seen].sort()).toEqual(['', 'film', 'key'])
})
