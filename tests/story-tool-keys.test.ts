import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { ROW } from '../src/story/gear/pieces.constants'
import { ARM } from '../src/story/hands/hands.constants'
import { toolDeed } from '../src/story/hands/press/tool'
import { Seam } from '../src/story/hands/weld/seam'
import type { Act, Cue } from '../src/story/hints/cue'
import { Joins } from '../src/story/hints/echo/joins'
import { Hints } from '../src/story/hints/hints'
import { LINES, MANNERS, NUMBERS } from '../src/story/hints/hints.constants'
import { keyWay } from '../src/story/hints/manner'
import { QUIET } from '../src/story/hints/road/road.constants'
import { Puffs } from '../src/story/land/craft/puffs'
import { WET } from '../src/story/land/ground/ground.constants'
import type { Shot } from '../src/story/line/shot'
import { Lore } from '../src/story/lore/lore'
import { Stone } from '../src/story/river/answer/stone'
import { landed } from './helpers/hintsRig'

const DT = 1 / 30
const TOOLS = ['torch', 'glove', 'line', 'rod'] as const
type Tool = (typeof TOOLS)[number]
type Rig = ReturnType<typeof landed>
const DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4']

const inHand = (tool: Tool): Rig => {
  const r = landed()
  const { gear } = r.hands
  gear.wear('glove', 'belt1')
  gear.wear('line', 'belt2')
  gear.wear('rod', 'belt3')
  gear.choose(ROW.findIndex((place) => gear.at(place) === tool))
  r.pilot.look = Math.PI / 2
  r.go(DT)
  return r
}

const shotOf = ({ scene }: Rig): Shot => Reflect.get(scene.works.line, 'shot') as Shot

/* What has him now. */
const doing = (r: Rig): Act | null => {
  const { torch, use, rod } = r.hands
  const { stone } = r.scene.rivers
  if (torch.flame !== null) {
    return 'weld'
  }
  if (stone !== null && use.target?.at === stone.at) {
    return stone.ice ? 'crack' : 'turn'
  }
  return rod.gather !== null ? 'shock' : shotOf(r).goes ? 'line' : null
}

const press = (r: Rig, code: string): void => {
  const fresh = Reflect.get(r.input, 'fresh') as Set<string>
  const keys = Reflect.get(r.input, 'keys') as Set<string>
  keys.add(code)
  fresh.add(code)
  r.go(DT * 2)
  fresh.clear()
  if (code !== 'KeyF') {
    keys.clear()
  }
}

const isTool = ({ act }: Cue): boolean => MANNERS[act].keys.key === 'f'
const told = (r: Rig): Cue[] => r.cues.cues().filter(isTool)
/* The keys that are shown for what F does, each with its act. */
const shown = (r: Rig): string[] => told(r).map((k) => `${k.act} ${keyWay(k).key}`)

/* He does what the hint says, key by key, and what comes of it is what it is about. */
const follows = (r: Rig): Act | null => {
  const [cue] = told(r)
  const { key } = keyWay(cue)
  if (key !== 'f') {
    press(r, DIGITS[NUMBERS.findIndex((k) => k === key)])
    expect(shown(r)).toEqual([`${cue.act} f`])
  }
  press(r, 'KeyF')
  return doing(r)
}

const seam = (r: Rig): void => void r.hands.spots.seams.push(new Seam('engine', { kind: 'iron', shape: 1, id: -1 }))
const bySeam = (r: Rig): void => {
  seam(r)
  r.stand(r.hands.spots.stand('engine'))
  r.go(DT)
}
/* Something before him that the glove answers and no other. */
const pushable = (r: Rig): void => {
  const { hands, pilot } = r
  r.hands.answerers.add({ aim: (force) => {
    const at = { col: pilot.col, row: pilot.row + ARM.near }
    return force === 'push' && hands.torch.flame === null ? { at, off: 0, stand: at, near: () => true, hit: () => undefined } : null
  } })
}
const stone = (ice: boolean, away: number) => (r: Rig): void => {
  r.draw()
  const at = { col: r.scene.ship.col + 150, row: r.scene.ship.row + 60 }
  Object.assign(r.scene.rivers, { stone: new Stone(at, ice, new Puffs()) })
  r.stand({ col: at.col - away, row: at.row })
  r.pilot.look = Math.PI
}
const lampBy = (off: number, lit = 0) => (r: Rig): void => {
  r.stand({ col: r.scene.ship.col + 110, row: r.scene.ship.row + 60 })
  r.scene.currents.lamps = [{ col: r.pilot.col + off, row: r.pilot.row, high: 25, seed: 1, lit }]
  r.scene.here.wet = () => WET.land
}
const ringed = (r: Rig): void => {
  r.stand({ col: r.scene.ship.col + 110, row: r.scene.ship.row + 60 })
  Object.defineProperty(r.scene.works.line, 'ringed', { get: () => ({ is: 'fast', col: 0, row: 0, up: 0 }), configurable: true })
}

describe('whatever the hint for F says is what F then does', () => {
  const cases: [string, (r: Rig) => void, Record<Tool, string[]>][] = [
    ['a seam in reach', bySeam, { torch: ['weld f'], glove: ['weld f'], line: ['weld f'], rod: ['weld f'] }],
    ['a seam in reach, and before him what the glove pushes', (r) => { bySeam(r); pushable(r) }, { torch: ['weld f'], glove: ['weld f'], line: ['weld f'], rod: ['weld f'] }],
    ['a stone he can push', stone(false, 14), { torch: ['turn f'], glove: ['turn f'], line: ['turn 1', 'line f'], rod: ['turn 1'] }],
    ['a stone of ice', stone(true, 14), { torch: ['crack f'], glove: ['crack f'], line: ['crack 1', 'line f'], rod: ['crack 1'] }],
    ['what the hook would take', ringed, { torch: [], glove: [], line: ['line f'], rod: [] }],
    ['a dead lamp', lampBy(35), { torch: [], glove: [], line: ['line f'], rod: ['shock f'] }],
    ['a dead lamp whose iron would strike him', lampBy(10), { torch: [], glove: [], line: ['line f'], rod: [] }],
    ['a dead lamp, and another one beside him', (r) => { lampBy(35)(r); r.scene.currents.lamps = [...r.scene.currents.lamps, { ...r.scene.currents.lamps[0], col: r.pilot.col - 8 }] }, { torch: [], glove: [], line: ['line f'], rod: [] }],
    ['a dead lamp, and iron beside him that burns already', (r) => { lampBy(35)(r); r.scene.currents.lamps = [...r.scene.currents.lamps, { ...r.scene.currents.lamps[0], col: r.pilot.col - 8, lit: 40 }] }, { torch: [], glove: [], line: ['line f'], rod: [] }],
    ['a dead lamp, and he in the water', (r) => { lampBy(35)(r); r.scene.here.wet = () => WET.shallow }, { torch: [], glove: [], line: ['line f'], rod: [] }],
    ['a lamp that burns', lampBy(35, 40), { torch: [], glove: [], line: ['line f'], rod: [] }],
  ]
  for (const [name, lay, keys] of cases) {
    test.each(TOOLS)(`${name}, in his hand the %s`, (tool) => {
      const r = inHand(tool)
      lay(r)
      expect(shown(r)).toEqual(keys[tool])
      if (keys[tool].length > 0) {
        const [cue] = told(r)
        expect(follows(r)).toBe(cue.act)
      }
    })
  }

  test.each(TOOLS)('an open seam out of reach, near her and far: the keys to walk by are shown first, and F only for what the hook would take, in his hand the %s', (tool) => {
    for (const off of [70, 150]) {
      const r = inHand(tool)
      seam(r)
      r.stand({ col: r.scene.ship.col + off, row: r.scene.ship.row + 40 })
      expect(r.cue('weld')?.far).toBe(true)
      expect(shown(r)).toEqual(tool === 'line' ? ['weld wasd', 'line f'] : ['weld wasd'])
      press(r, 'KeyF')
      expect(doing(r)).toBe(tool === 'line' ? 'line' : tool === 'rod' ? 'shock' : null)
    }
  })

  test.each([['turn', false], ['crack', true]] as const)('to %s one too far off he is only led', (act, ice) => {
    const r = inHand('line')
    stone(ice, 45)(r)
    expect(shown(r).filter((k) => k.startsWith(act))).toEqual([`${act} wasd`])
  })

  test('with the line in hand F goes to what falls on him, and to nothing else about him', () => {
    for (const atOnce of [true, false]) {
      const r = inHand('line')
      const at = { col: r.pilot.col, row: r.pilot.row - 60 }
      const falls = { at, off: 0, stand: at, near: () => true, atOnce, hit: () => undefined }
      r.hands.answerers.add({ aim: () => null, ahead: (force) => (force === 'push' ? falls : null) })
      const deed = toolDeed(r.hands)
      expect([atOnce, deed.does, deed.got?.use.piece]).toEqual(atOnce ? [true, 'gear', 'glove'] : [false, 'line', undefined])
    }
  })

  test('to ask what F would do with another tool leaves the one in his hand', () => {
    const r = inHand('glove')
    bySeam(r)
    pushable(r)
    shown(r)
    expect([r.hands.gear.chosen, toolDeed(r.hands).does]).toEqual(['glove', 'weld'])
  })
})

describe('in the picture', () => {
  const after = (cue: Cue): Hints => {
    const lore = new Lore()
    lore.restore({ kinds: [], acts: { go: 1, land: 1, walk: 1, take: 2, set: 1 } })
    const hints = new Hints(lore, { mouse: false })
    for (let t = 0; t < QUIET.place + 1; t += DT) {
      hints.step(DT, { place: 'foot', cues: () => [cue] })
    }
    return hints
  }
  const weld: Cue = { act: 'weld', x: 200, y: 120, far: false }

  test('another tool is taken by its number alone, with no film of the deed; with the right one the film comes', () => {
    const other = after({ ...weld, first: { key: '1', sign: 'spark' } })
    expect([other.cue?.act, other.film]).toEqual(['weld', null])
    expect(after(weld).film?.act).toBe('weld')
  })

  test('F does not light up in the line while he is only led to what it does', () => {
    const lit = (cue: Cue): boolean => {
      const hints = after(cue)
      const s = new Screen()
      s.size(480, 270, false)
      hints.paint(s)
      return (Reflect.get(hints, 'shows') as Set<string>).has('f')
    }
    expect([lit({ ...weld, far: true, toward: 'd', way: 'seam' }), lit(weld)]).toEqual([false, true])
  })

  test('nor does it join the line', () => {
    const line = (cue: Cue): boolean => {
      const joins = new Joins(new Lore())
      joins.step(DT, 'foot', new Set(), cue, [cue])
      return joins.line('foot').some((k) => k.key === 'f')
    }
    expect(LINES.foot.some((k) => k.key === 'f')).toBe(true)
    expect([line({ ...weld, far: true }), line({ ...weld, first: { key: '1', sign: 'spark' } }), line(weld)]).toEqual([false, false, true])
  })
})
