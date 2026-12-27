import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { PARTS } from '../src/story/flight/ship.constants'
import type { Goal } from '../src/story/hands/hullSpots'
import type { Load } from '../src/story/hands/things/load'
import { Seam } from '../src/story/hands/weld/seam'
import type { Act, Cue } from '../src/story/hints/cue'
import { GroundCues } from '../src/story/hints/groundCues'
import { Hints } from '../src/story/hints/hints'
import { GROUND_CUE, INK, LEADS } from '../src/story/hints/hints.constants'
import { keyWay } from '../src/story/hints/manner'
import { paintHint } from '../src/story/hints/paintHints'
import { BRINGS, FAR, ROAD } from '../src/story/hints/road/road.constants'
import { Road } from '../src/story/hints/road/road'
import { FORE } from '../src/story/land/ground/ground.constants'
import { MAP } from '../src/story/land/spot'
import { Lore } from '../src/story/lore/lore'
import { landed } from './helpers/hintsRig'
import { farming, landing, peopleWith, quietNews, withWorker } from './helpers/storyGround'

const DT = 0.1
const LOADS: readonly Load[] = ['iron', 'water', 'green', 'lens', 'gleam', 'jar', 'sheaf']
const learned = (): Lore => {
  const lore = new Lore()
  ROAD.forEach(({ act }) => Array.from({ length: 9 }, () => lore.did(act)))
  return lore
}

/* Each hint one sees who does nothing for so long, with when it came, and the longest time there was none. */
function watched(cues: GroundCues, lore: Lore, seconds: number): { seen: { act: Act; at: number; film: boolean; far: boolean; toward?: string }[]; none: number } {
  const hints = new Hints(lore, { mouse: false })
  const seen: ReturnType<typeof watched>['seen'] = []
  let [none, most] = [0, 0]
  for (let t = 0; t < seconds; t += DT) {
    cues.step(DT)
    const now = cues.cues()
    hints.step(DT, { place: cues.place, cues: () => now, talk: { busy: false, wants: false, tipped: () => undefined } })
    const { cue, film } = hints
    none = cue === null ? none + DT : 0
    most = Math.max(most, none)
    const last = seen.at(-1)
    if (cue !== null && (last?.act !== cue.act || last.film !== (film !== null))) {
      seen.push({ act: cue.act, at: t, film: film !== null, far: cue.far === true, toward: cue.toward })
    }
  }
  return { seen, none: most }
}

describe('one who has learned all of it', () => {
  test.each(['as it is', 'even'])('is never without a hint for long while something is asked of him: all loads, each part not welded yet, from all round her, the ground %s', (kind) => {
    const { cues, stand, scene, hands, bears, draw } = landed()
    if (kind === 'even') {
      draw()
    }
    const { ship, afoot: { floor, door } } = scene
    const round = [12, 20, 30, 45, 60, 110, 200, 330].flatMap((d) => Array.from({ length: 8 }, (_, k) => ({ col: ship.col + Math.cos((k / 4) * Math.PI) * d, row: ship.row + Math.sin((k / 4) * Math.PI) * d * FORE })))
    const places = [door, ...(['hatch', ...PARTS] as Goal[]).map((k) => hands.spots.stand(k)), ...round].filter((k) => floor.free(k.col, k.row))
    expect(places.length).toBeGreaterThan(40)
    const states: [string, () => void][] = [
      ...LOADS.map((load): [string, () => void] => [load, () => bears(load)]),
      ...PARTS.map((part): [string, () => void] => [`seam ${part}`, () => {
        Object.assign(hands.held, { item: null })
        hands.spots.seams.splice(0, 9, new Seam(part, { kind: 'iron', shape: 1, id: -1 }))
      }]),
    ]
    const lost: string[] = []
    for (const [name, set] of states) {
      for (const at of places) {
        set()
        stand(at)
        const { none } = watched(cues, learned(), 22)
        if (none > 20) {
          lost.push(`${name} ${Math.round(at.col - ship.col)} ${Math.round(at.row - ship.row)}`)
        }
      }
    }
    expect(lost).toEqual([])
  })

  test('sees the small key that leads there, and not the film again', () => {
    const { cues, stand, scene, bears } = landed()
    stand({ col: scene.ship.col + 60, row: scene.ship.row + 30 })
    bears('iron')
    const { seen } = watched(cues, learned(), 60)
    expect(seen.map(({ act, film, far }) => [act, film, far])).toEqual([['set', false, true]])
    expect(seen[0].at).toBeGreaterThanOrEqual(FAR.after - 2 * DT)
    expect(seen[0].at).toBeLessThan(FAR.after + 1)
    expect(seen[0].toward).toBeDefined()
  })

  test('with empty hands is led to the iron in sight while a part of hers wants it, and not to what is out of sight or not asked for', () => {
    const { cues, stand, scene, lay, draw } = landed()
    draw()
    const { ship, ports: { needs } } = scene
    const from = { col: ship.col + 110, row: ship.row + 30 }
    const told = (off: number): unknown[] => {
      lay({ col: from.col + off, row: from.row })
      stand(from)
      return watched(cues, learned(), 30).seen.map(({ act, film, far }) => [act, film, far])
    }
    needs.parts.fins = 0.3
    expect(told(60)).toEqual([['take', false, true]])
    expect(told(GROUND_CUE.sees + 20)).toEqual([])
    PARTS.forEach((k) => Object.assign(needs.parts, { [k]: 1 }))
    expect(told(60)).toEqual([])
  })
})

test('the small key of a way lights only the one that leads there', () => {
  const lit = (cue: Partial<Cue>): number => {
    const s = new Screen()
    s.size(200, 120, false)
    paintHint(s, { act: 'set', x: 100, y: 80, ...cue }, { key: 'wasd', how: 'press' }, undefined, 1, 0.1)
    const [r, g, b] = INK.lit
    const c = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0
    return s.px32.filter((k) => k >>> 0 === c).length
  }
  const [one, all] = [lit({ far: true, toward: 'a' }), lit({})]
  expect(one).toBeGreaterThan(0)
  expect(all).toBeGreaterThan(one * 3)
})

test('beside keys that lead somewhere stands whom they lead to, never an arrow', () => {
  expect([...BRINGS, 'take' as const].filter((act) => LEADS[act] === undefined || ['up', 'down'].includes(LEADS[act]))).toEqual([])
})

test('a part that is set and left: its weld first, and after a while the rest of the road too', () => {
  const { cues, stand, scene, hands, go } = landed()
  hands.spots.seams.push(new Seam('engine', { kind: 'iron', shape: 1, id: -1 }))
  stand({ col: scene.ship.col + 70, row: scene.ship.row + 40 })
  const acts = (): Act[] => cues.cues().map((k) => k.act)
  cues.step(DT)
  expect(acts()).toEqual(['weld'])
  for (let t = 0; t < GROUND_CUE.left; t += DT) {
    cues.step(DT)
  }
  expect(acts()[0]).toBe('weld')
  expect(acts()).toContain('walk')
  expect(acts()).toContain('aboard')
  stand(hands.spots.stand('engine'))
  go(0.1)
  cues.step(DT)
  expect(acts()).toEqual(['weld'])
})

describe('a house burns by him', () => {
  test('and he bears what puts nothing out: he lays it down first, then it is the water', () => {
    const { scene, cues, bears, stand, hands, bench, pilot } = landed()
    stand({ col: scene.ship.col + 90, row: scene.ship.row + 40 })
    const hut = { col: pilot.col + 30, row: pilot.row, r: 6, kind: 'hut' }
    Object.defineProperty(scene.danger.fire, 'burning', { get: () => [{ hut }], configurable: true })
    bench.water = (at) => (Math.hypot(at.col - pilot.col - 60, at.row - pilot.row) < 12 ? 'water' : null)
    const told = (): (string | undefined)[][] => {
      for (let k = 0; k < 20; k++) {
        cues.step(DT)
        cues.cues()
      }
      return cues.cues().map((k) => [k.act, k.need])
    }
    bears('iron')
    expect(told()).toEqual([['lay', 'now']])
    Object.assign(hands.held, { item: null })
    expect(told()).toEqual([['scoop', 'now']])
    bears('water')
    expect(told()).toEqual([['douse', 'now']])
  })

  test('and he stands at her hatch, where the key puts it into her: that is what is told', () => {
    const { scene, cues, bears, stand, hands, pilot } = landed()
    stand(hands.spots.stand('hatch'))
    const hut = { col: pilot.col + 30, row: pilot.row, r: 6, kind: 'hut' }
    Object.defineProperty(scene.danger.fire, 'burning', { get: () => [{ hut }], configurable: true })
    bears('jar')
    expect(hands.fits).toBe('hatch')
    expect(cues.cues().map((k) => [k.act, k.need, k.far])).toEqual([['stow', 'now', false]])
  })
})

test('what he lays down was laid down, with someone near too, and what he hands over was given', () => {
  const { scene, input, bears, stand, hands, pilot } = landed()
  const did: Act[] = []
  const cues = new GroundCues(scene, input, (act) => did.push(act))
  stand({ col: scene.ship.col + 90, row: scene.ship.row + 40 })
  const part = (how: () => void): Act[] => {
    bears('iron')
    cues.step(DT)
    did.length = 0
    how()
    cues.step(DT)
    return [...did]
  }
  cues.step(DT)
  expect(part(() => hands.lay())).toEqual(['lay'])
  Object.defineProperty(scene.villages.folk, 'all', { value: [{ col: pilot.col + 20, row: pilot.row, hidden: false }] })
  expect(part(() => hands.lay())).toEqual(['lay'])
  expect(part(() => hands.lay(true))).toEqual(['give'])
})

describe('while a beast bears him', () => {
  const mounted = () => {
    const r = landed()
    const who = { aloft: false }
    r.pilot.sits = true
    Object.assign(r.scene.dealings.riding, { who })
    const did: Act[] = []
    const cues = new GroundCues(r.scene, r.input, (act) => did.push(act))
    return { ...r, who, did, cues, told: () => cues.cues().map((k) => [k.act, k.need, keyWay(k).key]) }
  }

  test('he is told that it leaps and how he gets off, and nothing for his own legs and hands', () => {
    const { told, who } = mounted()
    expect(told()).toEqual([['bound', undefined, 'space'], ['dismount', undefined, 'e']])
    who.aloft = true
    expect(told()).toEqual([])
  })

  test('both are done once for each leap and each time he gets off, and after two their pictures come no more', () => {
    const { cues, who, did, pilot } = mounted()
    for (const aloft of [false, true, true, false, false]) {
      who.aloft = aloft
      cues.step(DT)
    }
    expect(did.filter((k) => k !== 'land')).toEqual(['bound'])
    pilot.sits = false
    cues.step(DT)
    cues.step(DT)
    expect(did.filter((k) => k !== 'land')).toEqual(['bound', 'dismount'])
    const lore = new Lore()
    const road = new Road(lore)
    const known = (act: Act, n: number): boolean => {
      for (let k = 0; k < n; k++) {
        lore.did(act)
      }
      return road.learned(act)
    }
    expect([known('bound', 1), known('bound', 1), known('dismount', 1), known('dismount', 1)]).toEqual([false, true, false, true])
  })

  test('when the world ends he is led to her, and at her ladder told to get off, which is what E does', () => {
    const { scene, told, says, pilot, cues, hands } = mounted()
    says.news = { ...says.news, prep: null }
    Object.defineProperty(scene, 'news', { get: () => says.news, configurable: true })
    const at = (to: { col: number; row: number }): ReturnType<typeof told> => {
      Object.assign(pilot, to)
      for (let k = 0; k < 30; k++) {
        cues.step(DT)
        cues.cues()
      }
      return told()
    }
    expect(at({ col: scene.ship.col + 90, row: scene.ship.row + 50 })).toEqual([['aboard', 'now', 'wasd']])
    expect(at(hands.spots.stand('hatch'))).toEqual([['dismount', 'now', 'e']])
    pilot.sits = false
    expect(told()).toEqual([['aboard', 'now', 'e']])
  })
})

test('people beyond this ground: on foot he is led aboard, to those of this ground he walks', () => {
  withWorker((worker) => {
    const { scene, says, go, input } = landing(worker)
    go(40, () => scene.phase === 'foot')
    const { spot = 0 } = scene.here.ground ?? {}
    const cell = Math.floor(spot / MAP.cols) * MAP.cols + ((spot % MAP.cols) + Math.floor(MAP.cols / 4)) % MAP.cols
    says.news = quietNews({ people: peopleWith([farming(cell)]), peopled: true })
    scene.ports.finds.lore.did('low')
    Object.assign(input, { mx: -999, my: -999 })
    go(3)
    const { afoot, villages: { afar }, works: { hands } } = scene
    const cues = new GroundCues(scene, input, () => undefined)
    const visit = (at: { col: number; row: number }): Cue | undefined => {
      Object.assign(afoot.pilot, at, { vx: 0, vy: 0, goal: null })
      go(0.1)
      for (let k = 0; k < 20; k++) {
        cues.step(DT)
        cues.cues()
      }
      return cues.cues().find((k) => k.act === 'visit')
    }
    expect([afar.share, afar.whose?.hamlet]).toEqual([1, null])
    const far = visit({ col: scene.ship.col + 60, row: scene.ship.row + 40 })
    expect([far?.far, far?.way, far?.toward !== undefined]).toEqual([true, 'home', true])
    const near = visit(hands.spots.stand('hatch'))
    expect([near?.far, near && keyWay(near).key]).toEqual([false, 'e'])
    Object.assign(afar, { whose: { hamlet: {}, village: null, at: { col: 0, row: 0 } } })
    const here = cues.cues().find((k) => k.act === 'visit')
    expect([here?.far, here && keyWay(here).key]).toEqual([undefined, 'wasd'])
  })
})
