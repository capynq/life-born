import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Marks } from '../src/story/dash/answer/marks'
import { ANSWER } from '../src/story/dash/answer/answer.constants'
import { rowOf } from '../src/story/dash/answer/row'
import { Wanted } from '../src/story/dash/answer/wanted'
import type { Needs } from '../src/story/flight/needs'
import { Pilot } from '../src/story/flight/pilot'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { GROWTHS } from '../src/story/grow/grow.constants'
import { Finds, noFinds } from '../src/story/hands/finds'
import { GLASS } from '../src/story/hands/hands.constants'
import { paintBorne } from '../src/story/hands/paintHands'
import { paintLoad } from '../src/story/hands/things/load'
import { Echo } from '../src/story/hints/echo/echo'
import { ECHO, FEW, JOINED_S, JOINS } from '../src/story/hints/echo/echo.constants'
import { Joins } from '../src/story/hints/echo/joins'
import type { Act, Place, Tells } from '../src/story/hints/cue'
import { LINES, MANNERS, SKIM, type Key } from '../src/story/hints/hints.constants'
import { mouseWay } from '../src/story/hints/manner'
import { SkyCues } from '../src/story/hints/skyCues'
import { canLand } from '../src/story/land/ground/groundWorld'
import { Here } from '../src/story/land/here'
import { LASTS } from '../src/story/land/land.constants'
import { Tracks } from '../src/story/land/view/tracks'
import { Lore } from '../src/story/lore/lore'
import { FINDS, REACH } from '../src/story/map/map.constants'
import { beyondOf, Bounds } from '../src/story/map/stars/bounds'
import { HeartRing } from '../src/story/map/stars/heartRing'
import { worldsOf } from '../src/story/map/stars/noted'
import type { FlightScene } from '../src/story/play/flightScene'
import { tellOf } from '../src/story/scan/space/tells'
import { starFactsAt } from '../src/story/system/starFacts'
import type { StorySystem, World } from '../src/story/system/storySystem'
import { GAS } from '../src/story/system/system.constants'
import { landed } from './helpers/hintsRig'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const DT = 1 / 60
const { frame, seed } = openAge600()
const system = flownSystem(firstStar(frame, seed))
const NOTHING: ReadonlySet<Key> = new Set()
const worldWith = (is: (w: World) => boolean, of: StorySystem = system): World => {
  const w = of.worlds.find(is)
  if (w === undefined) {
    throw new Error('no such world')
  }
  return w
}
const sheet = (): Screen => {
  const s = new Screen()
  s.size(200, 160, false)
  s.px32.fill(0xff000000)
  return s
}

describe('what helps her', () => {
  test('stands with the world that has it only once that was read', () => {
    const finds = new Finds(noFinds(null))
    const needs = { fuel: 0.1, air: 0.1, parts: {}, hurt: () => false } as unknown as Needs
    const marks = new Marks(system, needs, finds)
    const w = worldWith((k) => tellOf(k, rigPrepsOf(system)[k.id].prep).word === 'water')
    expect(marks.where('drop', w)).toBeNull()
    finds.scan(system.facts.planets[w.planet].slot, w.moon)
    const seen = marks.where('drop', w)
    expect(seen).not.toBeNull()
    expect(rowOf(['flask', 'from', 'drop'], { where: () => null }).map((k) => k.is)).toEqual(['picture', 'picture', 'picture'])
    expect(rowOf(['flask', 'from', 'drop'], { where: () => seen }).map((k) => k.is)).toEqual(['picture', 'picture', 'picture', 'world'])
  })
})

const rowFor = (needs: Needs, lore: Lore) => {
  const wanted = new Wanted(needs, lore, () => ({}), { where: () => null })
  return {
    stands: (s: number): boolean => {
      for (let t = 0; t < s; t += DT) {
        wanted.step(DT, false)
      }
      return wanted.stands
    },
  }
}

describe('the row of what she lacks', () => {
  test('says nothing before the first ground unless a tank is all but empty, and then takes its turn', () => {
    const lore = new Lore()
    const needs = { fuel: 0.9, air: 0.2, parts: { engine: 0.1 }, hurt: () => true } as unknown as Needs
    const { stands } = rowFor(needs, lore)
    expect(stands(ANSWER.first * 3)).toBe(false)
    Object.assign(needs, { air: ANSWER.bare / 2 })
    expect(stands(1)).toBe(true)
    expect(stands(ANSWER.shows + 1)).toBe(false)
    const next = rowFor(Object.assign(needs, { air: 0.2 }), new Lore())
    expect(next.stands(1)).toBe(false)
    const after = new Lore()
    const later = rowFor(needs, after)
    expect(later.stands(2)).toBe(false)
    after.did('land')
    expect(later.stands(2)).toBe(false)
    expect(later.stands(ANSWER.first)).toBe(true)
  })
  test('waits at first, but not when air or fuel runs low, and says it anew when it was well in between', () => {
    const needs = { fuel: 0.9, air: 0.9, parts: {}, hurt: () => false } as unknown as Needs
    const lore = new Lore()
    lore.did('land')
    const { stands } = rowFor(needs, lore)
    expect(stands(2)).toBe(false)
    Object.assign(needs, { air: 0.29 })
    expect(stands(1)).toBe(true)
    expect(stands(ANSWER.shows + 1)).toBe(false)
    Object.assign(needs, { fuel: 0.2 })
    expect(stands(1)).toBe(true)
    expect(stands(ANSWER.shows + 1)).toBe(false)
    Object.assign(needs, { fuel: 0.9 })
    expect(stands(1)).toBe(false)
    Object.assign(needs, { fuel: 0.2 })
    expect(stands(1)).toBe(true)
  })
})

describe('the bounds of the map', () => {
  /* What was found is a mark each; those he has not seen yet come one after another, once. */
  test('light a mark for each find about her heart, and let a new one glow only the first time', () => {
    const acts = new Map<string, number>()
    const lore = { finds: 3, times: (k: string) => acts.get(k) ?? 0, did: (k: string) => void acts.set(k, (acts.get(k) ?? 0) + 1) }
    const run = (): { lit: number; hot: number; most: number } => {
      const ring = new HeartRing({ owns: () => false }, lore)
      const marks = () => Array.from({ length: GROWTHS.jump.finds }, (_, k) => ring.mark(k))
      let hot = 0
      let most = 0
      for (let t = 0; t < 6; t += DT) {
        ring.step(DT)
        hot = Math.max(hot, ...marks().map((m) => m.hot))
        most = Math.max(most, marks().filter((m) => m.lit > 0).length)
      }
      return { lit: marks().filter((m) => m.lit === 1).length, hot, most }
    }
    expect(run()).toMatchObject({ lit: 3, most: 3 })
    expect(acts.get(FINDS.act)).toBe(3)
    expect(run()).toEqual({ lit: 3, hot: 0, most: 3 })
    lore.finds = 40
    const all = run()
    expect(all.lit).toBe(GROWTHS.jump.finds)
    expect(all.hot).toBeGreaterThan(0.9)
    expect(acts.get(FINDS.act)).toBe(GROWTHS.jump.finds)
  })
  test('are a ring she cannot miss, and what is missing beside her only until she can leap; a click makes both plainer', () => {
    const at = { x: 100, y: 80 }
    const scale = { box: 100, period: 520 }
    const much = (jumps: boolean, asked = false, beyond: { x: number; y: number }[] = []): number => {
      const s = sheet()
      const lore = { finds: 0, times: () => 0, did: () => {} }
      const bounds = new Bounds(jumps ? null : new HeartRing({ owns: () => false }, lore))
      if (asked) {
        bounds.ask()
        bounds.step(0.5, true)
      }
      bounds.paint(s, at, at, scale, beyond, 1)
      return s.px32.reduce((n, c) => n + (c & 0xff) + ((c >> 8) & 0xff) + ((c >> 16) & 0xff), 0)
    }
    expect(much(true)).toBeGreaterThan(0)
    expect(much(false)).toBeGreaterThan(much(true))
    expect(much(false, true)).toBeGreaterThan(much(false))
    expect(much(true, false, [{ x: 190, y: 80 }])).toBeGreaterThan(much(true))
  })
  test('go on to the few open stars beyond the ring', () => {
    const far = REACH.units + 1
    expect(beyondOf([{ open: true, units: 9 }, { open: false, units: far }, { open: true, units: far }])).toEqual([2])
  })
})

/* The first star of that universe with such a world without ground. */
function starWith(is: (w: World) => boolean): StorySystem {
  for (let k = 0; k < frame.count; k++) {
    const facts = starFactsAt(frame, seed, k)
    const found = facts.planets.length === 0 ? null : flownSystem({ ...firstStar(frame, seed), facts })
    if (found?.worlds.some((w) => is(w) && !canLand(rigPrepsOf(found)[w.id].prep)) === true) {
      return found
    }
  }
  throw new Error('no such star')
}

/* She hangs over a world, so fast. */
function over(system: StorySystem, world: World, { fuel = 0.4, speed = 0 } = {}) {
  const done: Act[] = []
  const lens = { px: 360, py: 225, w: 720, h: 450, z: 60 / world.r, x: (x: number) => 360 + ((x - world.x) * 60) / world.r, y: (y: number) => 225 + ((y - world.y) * 60) / world.r }
  const flight = { ship: { x: world.x, y: world.y, speed, main: { x: 0 }, field: { world, over: true } }, lens, size: 24, system, needs: { fuel }, pilot: { goal: null }, far: { of: () => null }, whole: { open: false } }
  const scene = { flight, share: 1, scout: { share: 1, ray: { up: { x: 0 }, sight: null, age: 0 } }, voice: null, dash: { chart: { over: false, at: { x: 0, y: 0 } } } }
  const cues = new SkyCues(scene as unknown as FlightScene, new Finds(noFinds(null)), { did: (act) => done.push(act), leaps: () => false })
  return { cues, done }
}

describe('a world without ground', () => {
  const far = starWith((w) => w.gas === GAS.giant)
  const giant = worldWith((w) => w.gas === GAS.giant, far)
  const veiled = starWith((w) => w.cls === 'sub-neptune')
  const small = worldWith((w) => w.cls === 'sub-neptune', veiled)
  const firm = worldWith((w) => canLand(rigPrepsOf(system)[w.id].prep))
  test('shows how she drinks from it until her tank is full, and never the landing', () => {
    const acts = (fuel: number): Act[] => over(far, giant, { fuel }).cues.cues().map((k) => k.act)
    expect(acts(0.4)).toContain('skim')
    expect(acts(0.4)).not.toContain('land')
    expect(acts(1)).not.toContain('skim')
    expect(over(system, firm).cues.cues().map((k) => k.act)).toContain('land')
    expect(over(system, firm).cues.cues().map((k) => k.act)).not.toContain('skim')
  })
  test('gives fuel from its envelope too, somewhat less, and all that tell of it agree', () => {
    expect(small.gas).toBeGreaterThan(0)
    expect(small.gas).toBeLessThan(giant.gas)
    expect(over(veiled, small).cues.cues().map((k) => k.act)).toContain('skim')
    expect(tellOf(small, rigPrepsOf(veiled)[small.id].prep)).toMatchObject({ word: 'hydrogen', use: 'fuel' })
    expect(worldsOf(veiled.facts)[small.planet]).toBe(true)
    const finds = new Finds(noFinds(null))
    finds.scan(veiled.facts.planets[small.planet].slot, small.moon)
    expect(new Marks(veiled, { hurt: () => false } as unknown as Needs, finds).where('bands', small)).not.toBeNull()
  })
  test('is drunk from by one who flies over it for a while, not by one who hangs there', () => {
    for (const [speed, n] of [[SKIM.fast + 1, 1], [0, 0]]) {
      const { cues, done } = over(far, giant, { speed })
      for (let t = 0; t < SKIM.s * 1.5; t += DT) {
        cues.step(DT)
      }
      expect(done.filter((k) => k === 'skim')).toHaveLength(n)
    }
  })
  test('answers a click on it with a sign that is soon gone', () => {
    const told = [{ x: 90, y: 70 }]
    const echo = new Echo({ times: () => 0 }, { px: 90, py: 70, heard: () => [], down: () => 0 })
    const scene = { place: 'fly', refused: () => told.pop() ?? null } as Tells
    echo.step(DT, scene)
    expect(echo.no?.at()).toEqual({ x: 90, y: 70 })
    for (let t = 0; t < ECHO.no + 0.1; t += DT) {
      echo.step(DT, scene)
    }
    expect(echo.no).toBeNull()
  })
})

describe('a button held on a world', () => {
  test('is the left one in the picture of it, the right one where left means go', () => {
    expect(mouseWay({ act: 'scan', film: 'sweep' })).toEqual({ key: 'left', how: 'hold' })
    expect(mouseWay({ act: 'scan' })).toEqual(MANNERS.scan.mouse)
    expect(MANNERS.scan.mouse.key).toBe('right')
  })
  test('looks at it once it is more than a click, and not where nothing is', () => {
    const w = { ...worldWith((k) => k.parent === null), x: 900, y: 0 }
    const pilot = new Pilot({ ...system, worlds: [w], anchors: [] } as unknown as StorySystem, { under: () => null } as never)
    const lens = { all: 0, z: 1, sun: 1, x: (v: number) => v - w.x + 200, y: (v: number) => v - w.y + 200, ux: (v: number) => v - 200 + w.x, uy: (v: number) => v - 200 + w.y, wx: (k: World) => k.x - w.x + 200, wy: (k: World) => k.y - w.y + 200, wr: (k: World) => k.r }
    const ship = { x: w.x + w.r * 6, y: w.y, vx: 0, vy: 0, heading: 0, field: { vx: 0, vy: 0, world: null } }
    const needs = { fuel: 1, push: 1, swing: 1, pull: 0, lame: 0, side: 0 }
    const hold = (mx: number, s: number): World | null => {
      let first = true
      for (let t = 0; t < s; t += DT) {
        const now = first
        pilot.step(DT, ship as never, needs as never, { down: () => 0, click: () => now, held: true, mx, my: 200 }, lens as never)
        first = false
      }
      return pilot.looks
    }
    expect(hold(200, 0.1)).toBeNull()
    expect(hold(200, 0.6)).toBe(w)
    expect(hold(200 + w.r * 4, 0.6)).toBeNull()
  })
})

describe('the line of keys', () => {
  const keys = (joins: Joins): string[] => joins.line('fly').map((k) => k.key)
  test('begins with two, and lights up what joins when it can first be of use', () => {
    const lore = new Lore()
    const joins = new Joins(lore)
    joins.step(DT, 'fly', NOTHING, null)
    expect(keys(joins)).toEqual(['wasd'])
    joins.step(DT, 'fly', NOTHING, { act: 'scan', x: 0, y: 0 })
    expect(keys(joins)).toEqual(['wasd', 'q'])
    expect([...joins.lit(NOTHING)]).toEqual(['q'])
    for (let t = 0; t < JOINED_S + 0.1; t += DT) {
      joins.step(DT, 'fly', NOTHING, null)
    }
    expect(joins.lit(NOTHING).size).toBe(0)
    lore.did('go')
    expect(keys(joins)).toContain('shift')
  })
  test('keeps a key once it was used, after a save too', () => {
    const lore = new Lore()
    expect(keys(new Joins(lore))).not.toContain('shift')
    new Joins(lore).step(DT, 'fly', new Set<Key>(['shift']), null)
    const again = new Lore()
    again.restore(lore.state)
    expect(keys(new Joins(again))).toContain('shift')
  })
  test('is never longer than three, and shows those that serve now', () => {
    const lore = new Lore()
    Object.keys(JOINS).forEach((key) => lore.did(`key/${key}`))
    const joins = new Joins(lore)
    for (const place of Object.keys(LINES) as Place[]) {
      expect([place, joins.line(place).length <= FEW.most]).toEqual([place, true])
    }
    const foot = (): Key[] => joins.line('foot').map((k) => k.key)
    expect(foot()).not.toContain('f')
    joins.step(DT, 'foot', NOTHING, null, [{ act: 'weld', x: 0, y: 0 }])
    expect(foot()).toContain('f')
    joins.step(FEW.stays + DT, 'foot', NOTHING, null)
    expect(foot()).not.toContain('f')
  })
  test('gives the room of a key he knows well to one he does not', () => {
    const lore = new Lore()
    const joins = new Joins(lore)
    const aboard = (): Key[] => joins.line('aboard').map((k) => k.key)
    expect(aboard()).toEqual(['wasd', 'e', 'shift'])
    for (let k = 0; k < FEW.well; k++) {
      joins.step(DT, 'aboard', new Set<Key>(['e']), null)
      joins.step(DT, 'aboard', NOTHING, null)
    }
    expect(aboard()).toEqual(['wasd', 'shift', 'space'])
  })
})

describe('water', () => {
  test('is seen to fill the glass, and an empty one is not like a full one', () => {
    const [none, half, full] = [0, 0.5, 1].map((much) => {
      const s = sheet()
      paintLoad(s, { kind: 'water', shape: 0, full: much }, 100, 80, 0)
      return s.px32.reduce((n, c) => n + (((c >> 16) & 0xff) > (c & 0xff) + 50 ? 1 : 0), 0)
    })
    expect(none).toBe(0)
    expect(half).toBeGreaterThan(10)
    expect(full).toBeGreaterThan(half + 10)
  })
  test('is out of his hands as soon as he throws it, and leaves the ground wet', () => {
    const { scene, hands, draw } = landed()
    draw()
    const { held, loose } = hands
    const { pilot } = scene.afoot
    const { tracks } = scene.works.bench
    const seen: string[] = []
    const { soak } = tracks
    tracks.soak = (col, row, green) => {
      seen.push(green ? 'green' : 'water')
      soak.call(tracks, col, row, green)
    }
    /* Far enough from her that she does not take it. */
    pilot.put({ col: pilot.col + 110, row: pilot.row }, null)
    held.scoop({ kind: 'water', shape: 0, id: -1 }, pilot.col, pilot.row)
    expect(held.full).toBe(0)
    const still = { x: 0, y: 0, wx: 0, wy: 0 } as never
    for (let t = 0; t < GLASS.fills + 0.1; t += DT) {
      held.step(DT, still, 0)
    }
    expect(held.full).toBe(1)
    const inHand = (): number => {
      const s = sheet()
      const plain = s.px32.slice()
      paintBorne(s, hands, scene.works.bench)
      return s.px32.reduce((n, c, k) => n + (c === plain[k] ? 0 : 1), 0)
    }
    const { here } = scene.works.bench
    Object.assign(here, { x: () => 100, flat: () => 80 })
    expect(inHand()).toBeGreaterThan(20)
    hands.lay()
    expect([held.item, inHand()]).toEqual([null, 0])
    const [thrown] = scene.works.bench.yard.things.filter((k) => k.kind === 'water' && k.air !== null)
    expect(loose.pours(thrown)).toBe(true)
    for (let t = 0; t < 2; t += DT) {
      held.step(DT, still, 0)
      loose.step(DT)
    }
    expect(seen).toEqual(['water'])
  })
  /* From over water to dry ground where some live, and the other way: by where it comes down, and as it was at the throw. */
  test('stays in the glass or leaves it from the throw on, wherever it comes by', () => {
    const { scene, hands: { loose } } = landed()
    const { pilot, here, folk } = scene.works.bench
    folk.among = () => true
    for (const [dry, whole] of [[true, true], [false, false]]) {
      const from = pilot.col + 120
      here.wet = (col) => (col < from + 10 === dry ? 0.2 : 0)
      const thing = loose.toss({ kind: 'water', shape: 0, id: -1 }, { col: from, row: pilot.row + 1 }, { z: 10, vc: 38, vr: 0, vz: 22 }, { laid: true })
      if (thing === null) {
        throw new Error('nothing was laid down')
      }
      const said = new Set<boolean>()
      for (let t = 0; t < 2 && thing.air !== null && scene.works.bench.yard.things.includes(thing); t += DT) {
        said.add(loose.pours(thing))
        loose.step(DT)
      }
      expect([...said]).toEqual([!whole])
      expect(scene.works.bench.yard.things.includes(thing)).toBe(whole)
    }
  })
  test('dries on the ground, and living water leaves green there', () => {
    const here = Object.assign(new Here(), { x: (v: number) => v, y: (v: number) => v }) as Here
    const wet = (green: boolean, age: number): Screen => {
      const s = sheet()
      s.px32.fill(0xffd0d0d0)
      const tracks = new Tracks()
      tracks.soak(100, 80, green)
      tracks.step(age)
      tracks.paint(s, here)
      return s
    }
    const changed = (s: Screen): number => s.px32.reduce((n, c) => n + (c === 0xffd0d0d0 ? 0 : 1), 0)
    expect(changed(wet(false, 2))).toBeGreaterThan(100)
    expect(changed(wet(false, LASTS.soak + 1))).toBe(0)
    expect(changed(wet(true, 5))).toBeGreaterThan(changed(wet(false, 5)))
  })
})
