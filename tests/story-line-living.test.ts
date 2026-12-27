import { describe, expect, test } from 'bun:test'
import { FORE, WET } from '../src/story/land/ground/ground.constants'
import { KEYS } from '../src/story/flight/keys.constants'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import type { Ground } from '../src/story/land/ground/ground'
import { nearestShallow } from '../src/story/land/footing'
import type { Cell, Here } from '../src/story/land/here'
import { SOUL } from '../src/story/land/line/souls.constants'
import { take } from '../src/story/land/settle'
import { Tracks } from '../src/story/land/view/tracks'
import { Folk } from '../src/story/village/folk/folk'
import type { Person } from '../src/story/village/folk/person'
import { Giftbook } from '../src/story/village/gifts'
import { apart, ringSearch } from '../src/story/village/lay/lie'
import { samplePlanet } from '../src/surface'
import { DT } from './helpers/storyAfoot'
import { farming, greenPrep, landing, peopleWith, quietNews, withWorker } from './helpers/storyGround'
import { lineOn } from './helpers/storyGroundLine'

type Landing = ReturnType<typeof landing>

/* A village by the water, with boats and one who swam out too far. */
const CELL = 4775
const PEOPLE = peopleWith([farming(CELL)])
const SHORE = bakeGround({ prep: { ...greenPrep, planet: samplePlanet('temperate', 4242) }, cell: CELL, find: false, people: PEOPLE, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })

function visit() {
  const r = lineOn(SHORE, SHORE.hamlets[0].hearth)
  const folk = new Folk(r.here, new Tracks(), new Giftbook())
  folk.arrive(SHORE, PEOPLE)
  folk.minds = (dt, who) => r.line.souls.minds(dt, who)
  r.line.souls.arrive(folk.all)
  const { line } = r
  line.living = { folk: () => folk.all, boats: () => folk.places.flatMap((k) => k.boats), beasts: () => [] }
  r.run(0.1)
  /* He stands on dry land some way from it and looks at it. */
  const faces = (at: Cell, off: number): void => {
    const spot = ringSearch(at, 8, 300, (c) => r.here.wet(c.col, c.row) === 0 && apart(c, at) > off)!
    r.pilot.put(spot, null)
    r.pilot.look = Math.atan2((at.row - spot.row) / FORE, at.col - spot.col)
    r.run(0.2)
  }
  const swimmer = (): Person | undefined => folk.all.find((k) => k.swims)
  return { ...r, folk, faces, swimmer }
}

/* One boat of theirs, on the water, and no other that lies beside it. */
function only({ folk, here }: ReturnType<typeof visit>) {
  const { boats } = folk.places[0]
  const boat = boats.find((k) => here.wet(k.col, k.row) >= WET.deep) ?? boats[0]
  boats.splice(0, boats.length, boat)
  return boat
}

const dry = (here: Here, { col, row }: Cell): boolean => here.wet(col, row) < WET.deep

describe('the line and those who live there', () => {
  test('one who swam out too far treads deep water within a shot of the shore, and F draws him out', () => {
    const r = visit()
    const who = r.swimmer()!
    expect(r.here.wet(who.col, who.row)).toBeGreaterThanOrEqual(WET.deep)
    expect(apart(nearestShallow(r.here, who), who)).toBeLessThan(SOUL.off)
    r.faces(who, 55)
    const { ringed } = r.line
    expect(ringed?.is === 'haul' && ringed.haul.what === who).toBe(true)
    r.run(6, {}, true, () => !who.swims)
    expect(who.swims).toBe(false)
    expect(dry(r.here, who)).toBe(true)
    expect(who.heed).toBeGreaterThan(0)
  })

  test('drawn from afar he has ground under his feet long before he is at hand, and thanks him all the same', () => {
    const r = visit()
    const who = r.swimmer()!
    r.faces(who, 100)
    const cheers: number[] = []
    Object.assign(r.works.hands.loose, { cheer: () => void cheers.push(apart(who, r.pilot)) })
    const step = (): boolean => {
      r.folk.minds?.(DT, who)
      return !who.swims
    }
    r.run(9, {}, true, step)
    expect(who.swims).toBe(false)
    expect(cheers).toHaveLength(1)
    expect(cheers[0]).toBeGreaterThan(SOUL.off / 4)
  })

  test('he is out there before one sees the place: nobody is put into the water by the line being worn, nor on a ground made anew', () => {
    const r = visit()
    const who = r.swimmer()!
    const at = { col: who.col, row: who.row }
    r.gear.choose(0)
    r.here.ground = { ...SHORE }
    r.run(0.5)
    expect(r.folk.all.filter((k) => k.swims)).toEqual([who])
    expect(apart(who, at)).toBeLessThan(2)
    r.line.souls.saved(who)
    r.here.ground = { ...SHORE }
    r.run(0.5)
    expect(r.swimmer()).toBeUndefined()
  })

  test('a village that grows while she stands there puts nobody in the water, one she comes down to may', () => {
    const swim = (scene: Landing['scene']): number => scene.villages.folk.all.filter((k) => k.swims).length
    withWorker((worker) => {
      const { scene, says, go, input } = landing(worker)
      const fresh = Reflect.get(input, 'fresh') as Set<string>
      go(40, () => scene.phase === 'foot')
      const { spot } = scene.here.ground!
      const news = quietNews({ people: peopleWith([farming(spot)]), peopled: true, lived: true })
      scene.works.hands.gear.wear('line', 'belt2')
      scene.afoot.send(null)
      go(20, () => scene.phase === 'aboard')
      says.news = news
      go(64, () => scene.villages.folk.all.length > 0)
      expect(scene.villages.folk.all.length).toBeGreaterThan(0)
      fresh.add('KeyE')
      go(8, () => scene.phase === 'foot')
      go(3)
      expect([scene.phase, swim(scene)]).toEqual(['foot', 0])
    })
    withWorker((worker) => {
      const { scene } = landing(worker)
      scene.lands.people = PEOPLE
      const comes = (ground: Ground, fresh: boolean): number => {
        scene.here.ground = ground
        take(scene, ground, fresh)
        return swim(scene)
      }
      expect([comes(SHORE, true), comes({ ...SHORE }, false)]).toEqual([1, 1])
      const who = scene.villages.folk.all.find((k) => k.swims)!
      scene.works.line.souls.saved(who)
      expect(comes({ ...SHORE }, false)).toBe(0)
    })
  })

  test('left alone he paddles home at last', () => {
    const r = visit()
    const who = r.swimmer()!
    for (let s = 0; s < SOUL.waits + 60 && who.swims; s += 0.1) {
      r.line.souls.minds(0.1, who)
    }
    expect(who.swims).toBe(false)
    expect(dry(r.here, who)).toBe(true)
  })

  test('one on land is only spun round where he stands, and then minds it', () => {
    const r = visit()
    const who = r.folk.all.find((k) => !k.swims && !k.hidden)!
    const was = { col: who.col, row: who.row }
    r.line.souls.spin(who)
    const faces = new Set<string>()
    for (let s = 0; s < SOUL.spins + 0.1; s += DT) {
      r.line.souls.minds(DT, who)
      faces.add(who.face)
    }
    expect(faces.size).toBe(3)
    expect(who.refuses).toBeCloseTo(SOUL.minds, 5)
    expect(apart(who, was)).toBeLessThan(2)
    expect(who.fallen).toBeLessThanOrEqual(0)
  })

  test('a boat comes over the water to him, stays afloat, and is let go again', () => {
    const r = visit()
    r.swimmer()!.swims = false
    const boat = only(r)
    r.faces(boat, 60)
    const { ringed } = r.line
    expect(ringed?.is === 'haul' && ringed.haul.what === boat).toBe(true)
    const far = apart(boat, r.pilot)
    r.run(2.5, {}, true, () => {
      expect(r.here.wet(boat.col, boat.row)).toBeGreaterThan(WET.land)
    })
    expect(boat.towed).toBe(true)
    expect(apart(boat, r.pilot)).toBeLessThan(far - 5)
    r.run(0.2)
    expect(boat.towed).toBe(false)
  })

  /* A boat on the rope, F still down. */
  const tows = () => {
    const r = visit()
    r.swimmer()!.swims = false
    const boat = only(r)
    r.faces(boat, 60)
    r.run(1.2, {}, true)
    expect(boat.towed).toBe(true)
    return { ...r, boat }
  }

  test('up the ladder by E with F held: the boat is free and the hook at home', () => {
    const r = tows()
    Object.assign(r.ship, { col: r.pilot.col, row: r.pilot.row - (r.works.hands.spots.stand('hatch').row - r.ship.row) })
    r.folk.places.length = 0
    r.taps.add(KEYS.hand[0])
    let home = false
    for (let k = 0; k < 90 && !home; k++) {
      home = r.step({}, true)
    }
    expect([home, r.boat.towed, r.line.held, r.line.shot.is]).toEqual([true, false, null, 'rests'])
  })

  test('the map, a page that is hidden or a ground made anew: the boat is free, and the hook on its way home', () => {
    const r = tows()
    r.line.frees()
    expect([r.boat.towed, r.line.held, r.line.shot.goes]).toEqual([false, null, false])
    r.run(3, {}, true)
    expect([r.boat.towed, r.line.held]).toEqual([false, null])
  })
})
