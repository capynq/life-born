import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { RockScene } from '../src/story/belt/rock/rockScene'
import { Gear } from '../src/story/gear/gear'
import { PARTS } from '../src/story/flight/ship.constants'
import { ARM } from '../src/story/hands/hands.constants'
import { Seam } from '../src/story/hands/weld/seam'
import type { Act, Cue, Place, Spot } from '../src/story/hints/cue'
import { GroundCues } from '../src/story/hints/groundCues'
import { Hints } from '../src/story/hints/hints'
import { GROUND_CUE } from '../src/story/hints/hints.constants'
import { AT_HAND, QUIET, STANDS } from '../src/story/hints/road/road.constants'
import { FORE, WET } from '../src/story/land/ground/ground.constants'
import { LADDER } from '../src/story/land/land.constants'
import { Lore } from '../src/story/lore/lore'
import { LEAN } from '../src/story/river/river.constants'
import { newStation } from '../src/story/station/kept'
import { HullCues } from '../src/story/station/hullCues'
import { WATCH } from '../src/story/station/plans/watch'
import { apart } from '../src/story/village/lay/lie'
import { hung } from './helpers/beltRig'
import { landed } from './helpers/hintsRig'
import { alongside, begun, beside, stayOf } from './helpers/postRig'
import { onFoot } from './helpers/stationRig'
import { FALL, landing, withWorker } from './helpers/storyGround'
import { standInPage } from './helpers/storyRig'

const DT = 1 / 30
const SLOW = 60000
/* So long he stands there until its tip must be before him. */
const SOON = 2
type Ground = ReturnType<typeof landed>

let leavePage: () => void
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const known = (...acts: Act[]): Lore => {
  const lore = new Lore()
  acts.forEach((k) => lore.did(k))
  return lore
}

/* The hints over what is told at a place; what stood, one after the other, and when. */
function watch(lore: Lore, place: Place, look: () => { cues: readonly Cue[]; stands: Spot | null }, moves: () => void = () => undefined) {
  const hints = new Hints(lore, { mouse: false })
  const told: { act: Act; at: number }[] = []
  let t = 0
  const film = (): Act | null => hints.film?.act ?? null
  const go = (seconds: number, until: () => boolean = () => false): boolean => {
    for (const end = t + seconds; t < end - 1e-6; t += DT) {
      moves()
      const { cues, stands } = look()
      hints.step(DT, { place, cues: () => cues, talk: { busy: false, wants: false, stands, tipped: () => undefined } })
      const now = film()
      if (now !== null && now !== told.at(-1)?.act) {
        told.push({ act: now, at: t })
      }
      if (until()) {
        return true
      }
    }
    return false
  }
  return { hints, lore, told, film, go }
}

const onGround = (r: Ground, lore: Lore) => watch(lore, 'foot', () => ({ cues: r.cues.cues(), stands: { x: r.pilot.col, y: r.pilot.row / FORE } }), () => {
  r.go(DT)
  r.cues.step(DT)
})

/* A ground with a lake that a stone holds back, somewhere about her. */
function byLake(): Ground {
  for (const v of [0.04, 0.13, 0.22]) {
    const r = landed({ ...FALL, u: -0.02, v })
    const { stone } = r.scene.rivers
    if (stone !== null && !stone.ice) {
      return r
    }
  }
  throw new Error('no lake about her')
}

/* He walks there on his own legs. */
const walks = (r: Ground, w: ReturnType<typeof onGround>, to: { col: number; row: number }, near = 2): void => {
  r.pilot.goal = { ...to }
  expect(w.go(25, () => apart(r.pilot, to) < near || (r.pilot.goal === null && apart(r.pilot, to) < near + 4))).toBe(true)
}

/* Free ground beside the stone, on her side of it. */
const byStone = ({ scene, floor }: Ground): { col: number; row: number } => {
  const { at } = scene.rivers.stone!
  const all = Array.from({ length: 16 }, (_, k) => ({ col: at.col + Math.cos((k / 8) * Math.PI) * LEAN.stands, row: at.row + Math.sin((k / 8) * Math.PI) * LEAN.stands * FORE }))
  return all.filter((k) => floor.free(k.col, k.row)).sort((a, b) => apart(a, scene.ship) - apart(b, scene.ship))[0]
}

const sets = ({ hands, scene }: Ground, n = 3): void => PARTS.slice(0, n).forEach((part) => {
  hands.spots.seams.push(new Seam(part, { kind: 'iron', shape: 1, id: -1 }))
  scene.ports.needs.parts[part] = 0.4
})

describe('the stone that holds a lake back', () => {
  test('is told of when he walks up to it, with nothing welded and nothing scanned', () => {
    const r = byLake()
    const w = onGround(r, known('go', 'land'))
    w.go(QUIET.place + 1)
    expect(w.film()).not.toBe('turn')
    walks(r, w, byStone(r))
    expect(w.go(SOON, () => w.film() === 'turn')).toBe(true)
    expect([w.lore.times('weld'), w.lore.times('scan'), w.hints.cue?.far]).toEqual([0, 0, false])
  }, SLOW)

  test('is told of too while three plates on her wait for the torch', () => {
    const r = byLake()
    const w = onGround(r, known('go', 'land', 'walk', 'take', 'set'))
    sets(r)
    w.go(QUIET.place + 3)
    walks(r, w, byStone(r))
    expect(w.go(SOON, () => w.film() === 'turn')).toBe(true)
    /* It stays, and does not give way to her far off. */
    w.go(STANDS.stays - SOON - 1)
    expect(w.film()).toBe('turn')
  }, SLOW)
})

describe('a newcomer steps out', () => {
  test.each([['go', 'land'], ['go', 'land', 'walk']] as Act[][])('and is not told of the door he came by, knowing %s and %s', (...acts) => {
    withWorker((worker) => {
      const { scene, input } = landing(worker)
      const desk = worker()
      Object.assign(input, { mx: -999, my: -999 })
      const cues = new GroundCues(scene, input, () => undefined)
      const { pilot } = scene.afoot
      const lore = known(...acts)
      const hints = new Hints(lore, { mouse: false })
      let first: Act | null = null
      for (let t = 0; t < 60 && first === null; t += DT) {
        desk.answer()
        scene.step(DT)
        cues.step(DT)
        const [on, list] = [scene.phase === 'foot', cues.cues()]
        hints.step(DT, { place: on ? cues.place : 'down', cues: () => list, talk: { busy: false, wants: false, stands: on ? { x: pilot.col, y: pilot.row / FORE } : null, tipped: () => undefined } })
        first = on ? (hints.film?.act ?? null) : null
      }
      expect(first).not.toBe('aboard')
      expect(first).not.toBeNull()
    })
  }, SLOW)
})

describe('a step short of a thing', () => {
  /* On the page he stopped 0.4 of a cell too far off, and nothing was told. */
  test.each([0.4, 2, 4, 7])('the stone is told of from %d cells beyond his reach too, with a key that brings him to it', (short) => {
    const r = byLake()
    const { at } = r.scene.rivers.stone!
    const off = LEAN.reach + short
    const sides = Array.from({ length: 16 }, (_, k) => ({ col: at.col + Math.cos((k / 8) * Math.PI) * off, row: at.row + Math.sin((k / 8) * Math.PI) * off * FORE })).filter((k) => r.floor.free(k.col, k.row))
    expect(sides.length).toBeGreaterThan(3)
    for (const side of sides) {
      const w = onGround(r, known('go', 'land', 'walk', 'take', 'set'))
      r.stand(side)
      w.go(QUIET.place)
      expect([side, w.go(SOON, () => w.film() === 'turn')]).toEqual([side, true])
      w.go(STANDS.stays - SOON - 1)
      expect(w.told.map((k) => k.act)).toEqual(['turn'])
      expect([w.hints.cue?.film, w.hints.cue?.far, w.hints.cue?.toward !== undefined]).toEqual(['lean', false, true])
    }
  }, SLOW)
})

describe('a tip he turns away from', () => {
  const ship: Spot = { x: 0, y: 0 }
  const rig = (act: Act) => {
    const him: Spot = { x: 40, y: 0 }
    const pace = { x: 0 }
    const cues = (): Cue[] => {
      const off = Math.abs(him.x - ship.x)
      return off > 160 ? [] : [{ act, x: 200, y: 200, far: off > 18, off, toward: 'a' }]
    }
    const w = watch(known('go', 'land', 'walk', 'take', 'set', 'weld'), 'foot', () => ({ cues: cues(), stands: { ...him } }), () => void (him.x += pace.x * DT))
    return { him, pace, w }
  }

  test('goes within about a second, is not told, and comes again when he is back there', () => {
    const { him, pace, w } = rig('aboard')
    w.go(QUIET.place + 1)
    expect(w.film()).toBe('aboard')
    w.go(STANDS.told + 0.5)
    pace.x = 55
    expect(w.go(1.3, () => w.hints.film === null)).toBe(true)
    expect(him.x).toBeLessThan(160)
    w.go(1.5)
    expect([w.lore.times('vain/aboard'), w.lore.times('aboard')]).toEqual([0, 0])
    pace.x = -55
    w.go(10, () => him.x < 12)
    pace.x = 0
    expect(w.go(SOON, () => w.film() === 'aboard')).toBe(true)
  })

  test('stays while he goes where it shows', () => {
    const { him, pace, w } = rig('aboard')
    him.x = 150
    w.go(QUIET.place + 1)
    expect(w.film()).toBe('aboard')
    pace.x = -30
    w.go(4)
    expect([w.film(), w.told.length]).toEqual(['aboard', 1])
  })
})

describe('what he passes', () => {
  /* Things in a row, which he walks along. */
  const row = (things: Partial<Record<Act, number>>, him = { x: 0 }) => {
    const pace = { x: 0 }
    const cues = (): Cue[] => [{ act: 'scan', x: 9, y: 9 }, ...Object.entries(things).map(([act, x]) => ({ act: act as Act, x: 100, y: 100, far: Math.abs(x - him.x) > 19, off: Math.abs(x - him.x), toward: x < him.x ? 'a' as const : 'd' as const })).filter((k) => k.off < 40)]
    const w = watch(known('go', 'land', 'walk'), 'foot', () => ({ cues: cues(), stands: { x: him.x, y: 0 } }), () => void (him.x += pace.x * DT))
    return { him, pace, w }
  }

  test('does not change the tip that stands', () => {
    const { him, pace, w } = row({ scoop: 160, turn: 230, lay: 300 })
    expect(w.go(PATIENT, () => w.film() === 'scan')).toBe(true)
    pace.x = 55
    w.go(20, () => him.x > 400)
    expect(w.told.map((k) => k.act)).toEqual(['scan'])
  })

  test('of two things beside him the nearer is told, and it keeps its place while he shuffles', () => {
    for (const [x, act] of [[104, 'scoop'], [112, 'turn']] as const) {
      const { him, pace, w } = row({ scoop: 100, turn: 116 }, { x })
      expect(w.go(QUIET.place + SOON, () => w.film() !== null)).toBe(true)
      expect(w.film()).toBe(act)
      for (let k = 0; k < 8; k++) {
        pace.x = k % 2 === 0 ? 4 : -4
        w.go(0.6)
      }
      expect([Math.round(him.x), w.told.map((k) => k.act)]).toEqual([x, [act]])
    }
    /* A step past the middle between them, and it is still the first. */
    const { him, w } = row({ scoop: 100, turn: 116 }, { x: 104 })
    w.go(QUIET.place + SOON, () => w.film() !== null)
    him.x = 110
    w.go(SOON)
    expect(w.told.map((k) => k.act)).toEqual(['scoop'])
  })

  test('is not told anew at each of many visits', () => {
    const { pace, him, w } = row({ take: 100 }, { x: 60 })
    let takes = 0
    for (let k = 0; k < 8; k++) {
      pace.x = 40
      w.go(5, () => him.x > 92)
      pace.x = 0
      takes += w.go(4, () => w.film() === 'take') ? 1 : 0
      w.go(STANDS.told + 1)
      pace.x = -40
      w.go(5, () => him.x < 55)
      pace.x = 0
      w.go(2)
    }
    expect(takes).toBeGreaterThanOrEqual(2)
    expect(takes).toBeLessThanOrEqual(4)
  })
})
/* Long enough for a later step of the road to be told. */
const PATIENT = 60

describe('with an empty lore, while a tip for something else stands, what he stands beside is told within two seconds', () => {
  const PLACES: Partial<Record<Act, [Place, Act]>> = { land: ['over', 'go'], dock: ['by', 'go'], lead: ['low', 'visit'], out: ['aboard', 'sleep'], leap: ['map', 'scan'], read: ['map', 'scan'], reel: ['hull', 'spring'], rod: ['hull', 'spring'], melt: ['hull', 'spring'], haul: ['hull', 'spring'], cling: ['hull', 'spring'] }

  test.each([...AT_HAND])('%s, by the rule alone', (act) => {
    const [place, other] = PLACES[act] ?? ['foot', 'walk']
    const cues: Cue[] = [{ act: other, x: 9, y: 9, far: true }]
    const w = watch(new Lore(), place, () => ({ cues, stands: { x: 0, y: 0 } }))
    expect(w.go(PATIENT, () => w.film() === other)).toBe(true)
    w.go(1)
    cues.push({ act, x: 100, y: 100, far: false, off: 5 })
    expect(w.go(SOON, () => w.film() === act)).toBe(true)
  })

  const pond = (r: Ground): { col: number; row: number } => {
    const at = { col: r.scene.ship.col + 150, row: r.scene.ship.row + 60 }
    const wet = (k: { col: number; row: number }): boolean => apart(k, at) < 20
    r.draw((k) => (wet(k) ? WET.shallow : WET.land))
    r.scene.works.bench.water = (k) => (wet(k) ? 'water' : null)
    return { col: at.col - 27, row: at.row }
  }
  const beyond = (r: Ground) => ({ col: r.scene.ship.col + 110, row: r.scene.ship.row + 60 })
  /* Each lays it out and says where he then stands. */
  const GROUND: Partial<Record<Act, (r: Ground) => { col: number; row: number }>> = {
    take: (r) => { r.draw(); const at = beyond(r); r.lay({ col: at.col + 6, row: at.row }); return at },
    weld: (r) => { r.draw(); sets(r, 1); return r.hands.spots.stand(PARTS[0]) },
    scoop: pond,
    set: (r) => { r.draw(); r.scene.ports.needs.parts.engine = 0.2; r.bears('iron'); return r.hands.spots.stand('engine') },
    stow: (r) => { r.draw(); r.bears('water'); return r.hands.spots.stand('hatch') },
    aboard: (r) => { r.draw(); return r.scene.afoot.door },
    lay: (r) => { const at = pond(r); r.scene.ports.needs.air = 0.01; r.bears('iron'); return at },
    give: (r) => {
      r.draw()
      const at = beyond(r)
      const who = { col: at.col - 25, row: at.row, hidden: false }
      Object.defineProperty(r.scene.villages.folk, 'all', { value: [who] })
      r.scene.villages.folk.wouldTake = () => ({ at: who, near: 30, role: 'carrier' }) as never
      r.bears('water')
      return at
    },
  }

  test.each(Object.keys(GROUND) as Act[])('%s, on a real ground', (act) => {
    const r = landed()
    const w = onGround(r, new Lore())
    r.stand({ col: r.scene.ship.col - 70, row: r.scene.ship.row + 50 })
    w.go(QUIET.place + 1)
    expect(w.film()).not.toBe(act)
    r.stand(GROUND[act]!(r))
    expect([act, w.go(SOON, () => w.film() === act), w.told]).toEqual([act, true, expect.anything()])
  }, SLOW)

  /* So far he stands from where he could do it. */
  const SHORT = 5
  test.each(['take', 'weld', 'scoop', 'set', 'stow', 'aboard', 'give'] as Act[])('%s, a step short of it', (act) => {
    const r = landed()
    const w = onGround(r, new Lore())
    r.stand({ col: r.scene.ship.col - 70, row: r.scene.ship.row + 50 })
    w.go(QUIET.place + 1)
    const at = GROUND[act]!(r)
    const by = act === 'take' ? ARM.reach - 6 + SHORT : ['set', 'weld', 'stow'].includes(act) ? GROUND_CUE.stand + SHORT : act === 'aboard' ? LADDER.draws + SHORT : SHORT
    r.stand(act === 'take' || act === 'scoop' ? { col: at.col - by, row: at.row } : { col: at.col + by, row: at.row })
    r.go(DT)
    expect([act, w.go(SOON, () => w.film() === act), w.told]).toEqual([act, true, expect.anything()])
  }, SLOW)

  const HULL: [Act, 'watch' | 'relay', (r: ReturnType<typeof onFoot>) => void][] = [
    ['reel', 'watch', (r) => { r.go(1.2, ['KeyD'], () => r.scene.errands.reach === 'line') }],
    ['take', 'watch', (r) => { r.scene.walker.put(201, 54) }],
    ['aboard', 'watch', (r) => { r.scene.walker.put(WATCH.dock.out, WATCH.dock.sole) }],
    ['stow', 'watch', (r) => { r.scene.carry.take('fuel', 0, 0, 0); r.scene.walker.put(WATCH.dock.out, WATCH.dock.sole) }],
    ['rod', 'relay', (r) => { r.scene.carry.take('tip', 0, 0, 0); r.scene.walker.put(150, -5); r.go(6, ['KeyD'], () => r.scene.errands.there('rod')); r.go(DT) }],
  ]
  test.each(HULL)('%s, at a real station', (act, kind, stands) => {
    const r = onFoot(newStation(0, kind), true, act === 'reel' ? { gear: new Gear() } : {})
    const cues = new HullCues(r.scene)
    const w = watch(new Lore(), 'hull', () => ({ cues: cues.all(), stands: r.scene.walker.middle }), () => r.go(DT))
    if (act !== 'reel') {
      r.scene.walker.put(-120, -13)
    }
    w.go(QUIET.place + 1)
    stands(r)
    expect([act, w.go(SOON, () => w.film() === act), w.told]).toEqual([act, true, expect.anything()])
  }, SLOW)

  test('melt, stow and aboard, on a real rock of a belt', () => {
    const { r, belt } = hung()
    r.press('KeyE')
    r.tick()
    const rock = belt.rock as RockScene
    const { walker, ground } = rock
    const w = watch(new Lore(), 'hull', () => ({ cues: belt.cues(), stands: walker.middle }), () => { r.tick(); r.tick() })
    const [, lode] = rock.rock.lodes
    w.go(QUIET.place + 1)
    walker.put(lode.x - 20, Math.floor(ground.roofAt(lode.x - 20)))
    expect(w.go(SOON, () => w.film() === 'melt')).toBe(true)
    walker.put(ground.plan.dock.out, ground.plan.dock.sole)
    expect(w.go(SOON + QUIET.near, () => w.film() === 'aboard')).toBe(true)
  }, SLOW)

  test('dock and out, by a real station', () => {
    const r = begun()
    const post = beside(r, 1.6)
    const { landings } = stayOf(r)
    expect(r.until(() => post.offer !== null, 600)).toBe(true)
    const by = watch(new Lore(), 'by', () => ({ cues: landings.cues(), stands: null }))
    expect(by.go(QUIET.place + SOON, () => by.film() === 'dock')).toBe(true)
    alongside(r)
    const held = watch(new Lore(), 'held', () => ({ cues: landings.cues(), stands: null }))
    expect(held.go(QUIET.place + SOON, () => held.film() === 'out')).toBe(true)
  }, SLOW)
})
